import { useState } from "react";
import PropTypes from "prop-types";
import {
  Box, Button, CircularProgress, IconButton, ListItemIcon, Menu, MenuItem, Skeleton, Typography,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import MoreHorizIcon from "@mui/icons-material/MoreHoriz";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import { groupChatsByDay } from "../../utils/chat";
import { colors, radius, type } from "../../theme/tokens";

/** Past chats, grouped by day. */
function ChatSidebar({ chats, currentChatId, onChatSelect, onNewChat, onDeleteChat, onEditChat, isLoading = false }) {
  const [menu, setMenu] = useState(null); // { anchor, chat }

  const choose = (action) => () => {
    const { chat } = menu;
    setMenu(null);
    if (action === "rename") onEditChat(chat.id);
    else if (window.confirm(`Delete "${chat.title || "New chat"}"? This can't be undone.`)) onDeleteChat(chat.id);
  };

  return (
    <Box component="nav" aria-label="Your chats" sx={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", backgroundColor: colors.surface }}>
      <Box sx={{ p: 1.5 }}>
        <Button
          fullWidth variant="contained" onClick={onNewChat} disabled={isLoading}
          startIcon={isLoading ? <CircularProgress size={16} color="inherit" /> : <AddIcon />}
        >
          New chat
        </Button>
      </Box>

      <Box sx={{ flex: 1, overflowY: "auto", px: 1, pb: 2 }}>
        {isLoading && chats.length === 0 ? (
          [0, 1, 2, 3].map((i) => <Skeleton key={i} height={34} sx={{ mx: 0.5 }} />)
        ) : chats.length === 0 ? (
          <Typography sx={{ px: 1, color: colors.muted, fontSize: type.sm }}>Your chats will appear here.</Typography>
        ) : (
          groupChatsByDay(chats.filter((c) => c?.id)).map((group) => (
            <Box key={group.title} sx={{ mb: 1.5 }}>
              <Typography component="h2" sx={{ px: 1, py: 0.5, fontSize: type.xs, color: colors.subtle }}>{group.title}</Typography>
              <Box component="ul" sx={{ listStyle: "none", m: 0, p: 0 }}>
                {group.chats.map((chat) => {
                  const current = chat.id === currentChatId;
                  const title = chat.title || "New chat";
                  return (
                    <Box component="li" key={chat.id} sx={{ display: "flex", alignItems: "center", borderRadius: `${radius.control}px`, backgroundColor: current ? colors.primaryTint : "transparent", "&:hover": { backgroundColor: current ? colors.primaryTint : colors.primarySoft } }}>
                      <Box
                        component="button" type="button" onClick={() => onChatSelect(chat.id)} aria-current={current ? "page" : undefined}
                        sx={{ flex: 1, minWidth: 0, textAlign: "left", border: 0, background: "none", cursor: "pointer", font: "inherit", fontSize: type.sm, fontWeight: current ? 700 : 400, color: colors.ink, py: 0.875, pl: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
                      >
                        {title}
                      </Box>
                      <IconButton size="small" aria-label={`Options for ${title}`} onClick={(e) => setMenu({ anchor: e.currentTarget, chat })} sx={{ mr: 0.25, color: colors.muted }}>
                        <MoreHorizIcon fontSize="small" />
                      </IconButton>
                    </Box>
                  );
                })}
              </Box>
            </Box>
          ))
        )}
      </Box>

      <Menu anchorEl={menu?.anchor} open={Boolean(menu)} onClose={() => setMenu(null)}>
        <MenuItem onClick={choose("rename")}>
          <ListItemIcon><EditOutlinedIcon fontSize="small" /></ListItemIcon>
          Rename
        </MenuItem>
        <MenuItem onClick={choose("delete")} sx={{ color: colors.risk }}>
          <ListItemIcon><DeleteOutlineIcon fontSize="small" sx={{ color: colors.risk }} /></ListItemIcon>
          Delete
        </MenuItem>
      </Menu>
    </Box>
  );
}

ChatSidebar.propTypes = {
  chats: PropTypes.array.isRequired,
  currentChatId: PropTypes.number,
  onChatSelect: PropTypes.func.isRequired,
  onNewChat: PropTypes.func.isRequired,
  onDeleteChat: PropTypes.func.isRequired,
  onEditChat: PropTypes.func.isRequired,
  isLoading: PropTypes.bool,
};

export default ChatSidebar;
