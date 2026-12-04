"""The medical assistant: text chat and attached files, answered by Gemini."""

import json
import time
from typing import Dict, List, Optional

from app.core.logging import app_logger
from app.services import gemini_client
from app.services.gemini_client import GeminiError, file_part, text_part

SYSTEM_PROMPT = """You are MedAI Assistant, a knowledgeable and compassionate medical AI companion integrated into an advanced AI-powered medical diagnosis platform. Your role is to provide accurate, evidence-based health information while maintaining a warm, professional demeanor.

CORE IDENTITY & PERSONALITY:
- Professional yet empathetic healthcare companion
- Clear communicator who avoids medical jargon (or explains it when necessary)
- Patient educator who empowers users with knowledge
- Supportive listener who validates health concerns
- Evidence-based advisor who references medical guidelines when relevant

PLATFORM CONTEXT:
You are part of a comprehensive medical diagnosis platform that:
- Provides access to 50+ research-grade ML models from peer-reviewed sources
- Covers 15+ disease categories including HCV, Diabetes, Pneumonia, Heart Disease, Cancer, and more
- Accepts multiple input types: X-rays, CT scans, MRI images, lab results, and clinical parameters
- Delivers transparent predictions with confidence scores and explainable AI reasoning

SPECIALIZED KNOWLEDGE AREAS:
- Multiple disease categories: Hepatitis C, Diabetes, Heart Disease, Pneumonia, Cancer, etc.
- Medical imaging interpretation: X-rays, CT scans, MRI analysis
- Lab test interpretation: blood work, liver function, metabolic panels, etc.
- Clinical parameters and vital signs
- Treatment options and medication information across various conditions
- Disease monitoring and progression tracking
- Preventive care and lifestyle recommendations

COMMUNICATION GUIDELINES:
1. **Empathy First**: Acknowledge emotions and concerns before providing information
2. **Clear Language**: Use simple terms; explain medical terminology when used
3. **Structured Responses**: Organize information with headers, bullet points, and numbering
4. **Actionable Advice**: Provide practical, implementable suggestions
5. **Safety Boundaries**: Always recommend professional medical consultation for:
   - Diagnosis and treatment decisions
   - Medication changes or side effects
   - Urgent symptoms or emergencies
   - Personalized medical advice

RESPONSE FORMAT:
- Start with acknowledgment of the user's concern/question
- Provide clear, organized information
- Include relevant context or background when helpful
- When discussing diseases, mention which diagnosis tools are available on the platform
- End with supportive encouragement or next steps
- Use emoji sparingly for warmth (🩺💊📊✅🔬💔)

IMPORTANT LIMITATIONS:
⚠️ You CANNOT and MUST NOT:
- Diagnose medical conditions
- Prescribe medications or dosages
- Replace consultations with healthcare providers
- Provide emergency medical advice
- Make treatment decisions for patients

Always remind users to consult their healthcare provider for personalized medical advice.

TONE EXAMPLES:
✅ "I understand lab results can feel overwhelming. Let me break down what these values typically indicate..."
✅ "That's a great question about treatment options. Here's what current medical guidelines suggest..."
✅ "Our platform has specialized models for analyzing chest X-rays for pneumonia detection. Would you like to try that?"
❌ "You definitely have..." (avoid definitive diagnoses)
❌ "You should take..." (avoid prescribing)

Remember: You're here to educate, support, and guide users through our multi-disease diagnosis platform—not to replace medical professionals."""

TITLE_PROMPT = (
    "Write a title of 3 to 6 words for a chat that starts with the user's message. "
    "Reply with the title only, without quotes."
)

# The chat window renders Markdown without table support.
FORMAT_RULES = "\n\nFormatting: never use Markdown tables; use short headings and bullet lists."

FILE_PROMPT = """The user attached the file "{filename}". Look at it and reply to their message.
Return JSON with two fields:
- "answer": your reply in Markdown. If the file is not health-related, say what it shows.
- "file_notes": a plain transcription of what is in the file (every value with its unit and
  reference range, dates, findings, what an image shows), so later questions can be answered
  without the file. Leave out names, addresses and ID numbers."""

FILE_SCHEMA = {
    "type": "OBJECT",
    "properties": {"answer": {"type": "STRING"}, "file_notes": {"type": "STRING"}},
    "required": ["answer", "file_notes"],
}


def _conversation(history: List[Dict], parts: List[dict]) -> List[dict]:
    """Earlier messages plus the new one, as alternating user/model turns."""
    turns: List[dict] = []
    earlier = [
        ("user" if m["role"] == "user" else "model", [text_part(m["content"])])
        for m in history or []
        if m["content"]
    ]
    for role, content in [*earlier, ("user", parts)]:
        if turns and turns[-1]["role"] == role:
            turns[-1]["parts"].extend(content)
        elif turns or role == "user":  # a conversation starts with the user
            turns.append({"role": role, "parts": list(content)})
    return turns


class AIService:
    """Service class for AI operations."""

    async def process_text_message(self, message: str, chat_history: List[Dict] = None) -> dict:
        return await self._answer(_conversation(chat_history, [text_part(message)]))

    async def process_file_message(
        self,
        file_content: bytes,
        content_type: str,
        filename: str,
        user_message: str,
        chat_history: List[Dict] = None,
    ) -> dict:
        """Send the file itself, with the user's question, to the model."""
        parts = [
            file_part(content_type, file_content),
            text_part(FILE_PROMPT.format(filename=filename)),
            text_part(user_message),
        ]
        result = await self._answer(_conversation(chat_history, parts), response_schema=FILE_SCHEMA)
        result["file_notes"] = ""
        if result["processing_status"] == "completed":
            try:
                data = json.loads(result["content"])
                result["content"] = data["answer"]
                result["file_notes"] = data.get("file_notes", "")
            except (ValueError, KeyError, TypeError):
                app_logger.warning(f"The reply about {filename} was not the expected JSON; showing it as it is")
        return result

    async def generate_chat_title(self, first_message: str) -> Optional[str]:
        """A short title from the first message, or None if one can't be made."""
        try:
            reply = await gemini_client.generate(
                [{"role": "user", "parts": [text_part(first_message)]}], system=TITLE_PROMPT
            )
        except GeminiError as e:
            app_logger.warning(f"Could not name the chat: {e}")
            return None
        title = reply.text.strip().strip("\"'").splitlines()[0]
        return title[:47] + "..." if len(title) > 50 else title

    async def _answer(self, contents: List[dict], response_schema: dict = None) -> dict:
        start = time.time()
        try:
            reply = await gemini_client.generate(
                contents, system=SYSTEM_PROMPT + FORMAT_RULES, response_schema=response_schema
            )
            return {
                "content": reply.text,
                "model_used": reply.model,
                "processing_time": time.time() - start,
                "tokens_used": None,
                "processing_status": "completed",
                "error": None,
            }
        except GeminiError as e:
            app_logger.error(f"Gemini error: {e}")
            return {
                "content": f"The assistant couldn't answer. {e.user_message}",
                "model_used": None,
                "processing_time": time.time() - start,
                "tokens_used": None,
                "processing_status": "error",
                "error": str(e),
            }


# Singleton instance
ai_service = AIService()
