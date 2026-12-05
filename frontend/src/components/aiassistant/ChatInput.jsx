import { useState } from "react";
import PropTypes from "prop-types";
import { Alert, Box, Button, InputBase, Typography } from "@mui/material";
import AttachFileIcon from "@mui/icons-material/AttachFile";
import AttachmentSlip from "./AttachmentSlip";
import { ACCEPTED_FILES } from "../../utils/chat";
import { colors, radius, type } from "../../theme/tokens";

/** Where a question is typed. The attached files are owned by the page, which also takes drops. */
function ChatInput({ onSendMessage, onFileUpload, attachments, inputRef, busy }) {
  const [text, setText] = useState("");
  const { items, error, add, remove, clear, clearError } = attachments;
  const canSend = !busy && (text.trim() !== "" || items.length > 0);

  const send = () => {
    if (!canSend) return;
    const question = text.trim();
    setText("");
    if (items.length > 0) {
      const files = items.map((item) => item.file);
      clear();
      onFileUpload(files, question);
    } else {
      onSendMessage(question);
    }
  };

  const onKeyDown = (event) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      send();
    }
  };

  return (
    <Box sx={{ width: "100%", maxWidth: 760, mx: "auto", px: { xs: 1.5, sm: 3 }, pb: 1.5 }}>
      {error && (
        <Alert severity="error" onClose={clearError} sx={{ mb: 1 }}>{error}</Alert>
      )}
      <Box sx={{ border: `1px solid ${colors.fieldBorder}`, borderRadius: `${radius.panel}px`, backgroundColor: colors.paper, p: 1, "&:focus-within": { borderColor: colors.primary, boxShadow: `0 0 0 1px ${colors.primary}` } }}>
        {items.length > 0 && (
          <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1, p: 0.5, mb: 0.5 }}>
            {items.map((item) => (
              <AttachmentSlip
                key={item.id} name={item.file.name} contentType={item.file.type} size={item.file.size}
                preview={item.preview} onRemove={() => remove(item.id)}
              />
            ))}
          </Box>
        )}
        <InputBase
          fullWidth multiline maxRows={6} value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder={items.length > 0 ? "What would you like to know about it?" : "Ask a health question"}
          inputProps={{ "aria-label": "Your message", maxLength: 10000 }}
          sx={{ px: 1, py: 0.5, fontSize: type.base, color: colors.ink }}
        />
        <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1, mt: 0.5 }}>
          <Button startIcon={<AttachFileIcon />} onClick={() => inputRef.current?.click()} sx={{ color: colors.primary }}>
            Attach file
          </Button>
          <input
            ref={inputRef} type="file" hidden multiple accept={ACCEPTED_FILES.join(",")}
            onChange={(e) => {
              add(e.target.files);
              e.target.value = "";
            }}
          />
          <Button variant="contained" onClick={send} disabled={!canSend}>Send</Button>
        </Box>
      </Box>
      <Typography sx={{ mt: 0.75, fontSize: type.xs, color: colors.subtle, textAlign: "center" }}>
        Answers can be wrong and are not a diagnosis. Messages and files are sent to Google Gemini.
      </Typography>
    </Box>
  );
}

ChatInput.propTypes = {
  onSendMessage: PropTypes.func.isRequired,
  onFileUpload: PropTypes.func.isRequired,
  attachments: PropTypes.shape({
    items: PropTypes.array.isRequired,
    error: PropTypes.string.isRequired,
    add: PropTypes.func.isRequired,
    remove: PropTypes.func.isRequired,
    clear: PropTypes.func.isRequired,
    clearError: PropTypes.func.isRequired,
  }).isRequired,
  inputRef: PropTypes.object.isRequired,
  busy: PropTypes.bool,
};

export default ChatInput;
