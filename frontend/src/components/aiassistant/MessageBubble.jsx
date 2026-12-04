import PropTypes from "prop-types";
import { Box, Link, Typography } from "@mui/material";
import ErrorOutlineIcon from "@mui/icons-material/ErrorOutline";
import ReactMarkdown from "react-markdown";
import AttachmentSlip from "./AttachmentSlip";
import { parseApiDate } from "../../utils/resultFormat";
import { colors, radius, type } from "../../theme/tokens";

// An answer is read like a short written report, so it gets document typography.
const answerStyles = {
  color: colors.ink,
  fontSize: type.base,
  lineHeight: 1.65,
  overflowWrap: "anywhere",
  "& > :first-of-type": { mt: 0 },
  "& > :last-child": { mb: 0 },
  "& p": { my: 1 },
  "& h1, & h2, & h3, & h4": { fontSize: "1.0625rem", lineHeight: 1.35, mt: 2.5, mb: 0.75 },
  "& ul, & ol": { my: 1, pl: 3 },
  "& li": { mb: 0.5 },
  "& hr": { border: 0, borderTop: `1px solid ${colors.line}`, my: 2 },
  "& blockquote": { m: 0, my: 1.5, px: 1.5, py: 0.5, backgroundColor: colors.surface, borderRadius: `${radius.control}px` },
  "& code": { backgroundColor: colors.surface, px: 0.5, borderRadius: "3px", fontSize: "0.9em" },
  "& pre": { overflowX: "auto", p: 1.5, backgroundColor: colors.surface, borderRadius: `${radius.control}px` },
};

const markdownComponents = {
  // eslint-disable-next-line react/prop-types
  a: ({ href, children }) => (
    <Link href={href} target="_blank" rel="noopener noreferrer">{children}</Link>
  ),
};

function MessageBubble({ message }) {
  const isUser = message.role === "user" || message.is_from_user === true;
  const failed = message.processing_status === "error";
  const file = message.file_metadata?.filename ? message.file_metadata : null;
  const sentAt = parseApiDate(message.created_at);
  const time = sentAt ? sentAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "";

  if (isUser) {
    return (
      <Box sx={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 0.75 }}>
        {file && (
          <AttachmentSlip name={file.filename} contentType={file.content_type} size={file.size} preview={message.preview} />
        )}
        <Box sx={{ maxWidth: "min(80%, 36rem)", px: 1.75, py: 1.25, backgroundColor: colors.primarySoft, borderRadius: `${radius.panel}px` }}>
          <Typography sx={{ color: colors.ink, lineHeight: 1.55, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
            {message.content}
          </Typography>
        </Box>
        {time && <Typography sx={{ fontSize: type.xs, color: colors.subtle }}>{time}</Typography>}
      </Box>
    );
  }

  if (failed) {
    return (
      <Box role="alert" sx={{ display: "flex", gap: 1, p: 1.5, color: colors.risk, backgroundColor: colors.riskSoft, borderRadius: `${radius.panel}px` }}>
        <ErrorOutlineIcon fontSize="small" sx={{ mt: "2px" }} />
        <Typography sx={{ lineHeight: 1.55 }}>{message.content}</Typography>
      </Box>
    );
  }

  return (
    <Box component="article" aria-label="Assistant's answer">
      <Box sx={answerStyles}>
        <ReactMarkdown components={markdownComponents}>{message.content}</ReactMarkdown>
      </Box>
      {time && <Typography sx={{ fontSize: type.xs, color: colors.subtle, mt: 0.75 }}>{time}</Typography>}
    </Box>
  );
}

MessageBubble.propTypes = {
  message: PropTypes.shape({
    content: PropTypes.string.isRequired,
    role: PropTypes.string,
    is_from_user: PropTypes.bool,
    processing_status: PropTypes.string,
    file_metadata: PropTypes.shape({ filename: PropTypes.string, content_type: PropTypes.string, size: PropTypes.number }),
    preview: PropTypes.string,
    created_at: PropTypes.string,
  }).isRequired,
};

export default MessageBubble;
