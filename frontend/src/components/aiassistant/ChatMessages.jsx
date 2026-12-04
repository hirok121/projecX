import { useEffect, useRef } from "react";
import PropTypes from "prop-types";
import { Box, Button, ButtonBase, CircularProgress, Skeleton, Typography } from "@mui/material";
import UploadFileOutlinedIcon from "@mui/icons-material/UploadFileOutlined";
import MessageBubble from "./MessageBubble";
import { colors, radius, type } from "../../theme/tokens";

const STARTERS = [
  "What does a low hemoglobin value mean?",
  "Which tests check how well the liver works?",
  "How should I prepare for an MRI scan?",
];

const column = { width: "100%", maxWidth: 760, mx: "auto", px: { xs: 2, sm: 3 } };

/** The conversation, or an invitation to start one. */
function ChatMessages({ messages, loadingChat, replying, onAsk, onAttach }) {
  const end = useRef(null);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [messages.length, replying]);

  const waitingOnFile = Boolean(messages[messages.length - 1]?.file_metadata);

  return (
    <Box sx={{ flex: 1, minHeight: 0, overflowY: "auto", display: "flex", flexDirection: "column" }}>
      {loadingChat ? (
        <Box sx={{ ...column, py: 3 }} role="status" aria-label="Loading the chat">
          <Skeleton width="45%" sx={{ ml: "auto", mb: 2 }} />
          <Skeleton width="90%" />
          <Skeleton width="80%" />
          <Skeleton width="60%" />
        </Box>
      ) : messages.length === 0 && !replying ? (
        <Box sx={{ ...column, my: "auto", py: 4 }}>
          <Typography component="h1" sx={{ fontSize: { xs: type.lg, sm: type.xl }, fontWeight: 700, lineHeight: 1.2, color: colors.ink }}>
            Ask about your health, or share a report
          </Typography>
          <ButtonBase
            onClick={onAttach}
            sx={{ mt: 2.5, width: "100%", display: "flex", alignItems: "center", justifyContent: "flex-start", gap: 1.5, textAlign: "left", p: 2, border: `1.5px dashed ${colors.fieldBorder}`, borderRadius: `${radius.panel}px`, "&:hover": { backgroundColor: colors.primarySoft, borderColor: colors.primary }, "&.Mui-focusVisible": { outline: `3px solid ${colors.primary}`, outlineOffset: 2 } }}
          >
            <UploadFileOutlinedIcon sx={{ fontSize: 30, color: colors.primary }} />
            <Box>
              <Typography sx={{ fontWeight: 700, color: colors.ink }}>Add a lab report or scan</Typography>
              <Typography sx={{ fontSize: type.sm, color: colors.muted }}>
                Drop it anywhere here, or click to choose. JPG, PNG, WebP or PDF, up to 10 MB.
              </Typography>
            </Box>
          </ButtonBase>
          <Box sx={{ mt: 2.5, display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 0.5 }}>
            {STARTERS.map((question) => (
              <Button key={question} onClick={() => onAsk(question)} sx={{ px: 1, textAlign: "left", fontWeight: 400 }}>
                {question}
              </Button>
            ))}
          </Box>
        </Box>
      ) : (
        <Box sx={{ ...column, py: 3, display: "flex", flexDirection: "column", gap: 3 }}>
          {messages.map((message) => (
            <MessageBubble key={message.id} message={message} />
          ))}
          {replying && (
            <Box role="status" sx={{ display: "flex", alignItems: "center", gap: 1.25, color: colors.muted }}>
              <CircularProgress size={18} />
              <Typography sx={{ fontSize: type.sm }}>
                {waitingOnFile ? "Reading your file. This can take up to a minute." : "Writing an answer…"}
              </Typography>
            </Box>
          )}
        </Box>
      )}
      <div ref={end} />
    </Box>
  );
}

ChatMessages.propTypes = {
  messages: PropTypes.array.isRequired,
  loadingChat: PropTypes.bool,
  replying: PropTypes.bool,
  onAsk: PropTypes.func.isRequired,
  onAttach: PropTypes.func.isRequired,
};

export default ChatMessages;
