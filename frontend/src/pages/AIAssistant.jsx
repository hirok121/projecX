import { useState, useEffect, useCallback, useRef } from "react";
import { Alert, Box, Drawer, IconButton, Snackbar, Typography, useMediaQuery, useTheme } from "@mui/material";
import MenuIcon from "@mui/icons-material/Menu";
import NavBar from "../components/layout/NavBar";
import ChatSidebar from "../components/aiassistant/ChatSidebar";
import ChatMessages from "../components/aiassistant/ChatMessages";
import ChatInput from "../components/aiassistant/ChatInput";
import { useAttachments } from "../hooks/useAttachments";
import { colors, radius, type } from "../theme/tokens";
import { aiAssistantService } from "../services/aiAssistantAPI";
import logger from "../utils/logger";

// Helper function to generate unique IDs
const generateUniqueId = (prefix = "") => {
  return `${prefix}${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
};

function AIAssistant() {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("md"));

  // State management
  const [chats, setChats] = useState([]);
  const [currentChatId, setCurrentChatId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [messageLoading, setmessageLoading] = useState(false);
  const [sidebarLoading, setSidebarLoading] = useState(false);
  const [chatMessageLoading, setChatMessageLoading] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(!isMobile);
  const [error, setError] = useState(null);
  const attachments = useAttachments();
  const fileInput = useRef(null);
  const [dragging, setDragging] = useState(false);

  // Clicks or sends that arrive while a chat is being created share that one request.
  const creatingChat = useRef(null);
  const requestNewChat = useCallback(() => {
    creatingChat.current ??= aiAssistantService.createChat().finally(() => {
      creatingChat.current = null;
    });
    return creatingChat.current;
  }, []);
  // The server hands back the existing empty chat, so it must not be listed twice.
  const putOnTop = useCallback((chat) => {
    setChats((prev) => [chat, ...prev.filter((c) => c.id !== chat.id)]);
  }, []);

  // The chat list starts open beside the chat on wide screens and closed on phones. The
  // screen size is only known after the first render, so follow it here.
  useEffect(() => {
    setSidebarOpen(!isMobile);
  }, [isMobile]);

  // Load chats on component mount
  useEffect(() => {
    loadChats();
  }, []);

  const loadChats = async () => {
    setSidebarLoading(true);
    setIsLoading(true);
    try {
      const response = await aiAssistantService.getChats();
      logger.log("API response getchats:", response);
      if (response.success) {
        setChats(response.data);
      } else {
        logger.warn("API not available");
        setChats([]);
        setError("Unable to load chats. Please check your connection.");
      }
    } catch (error) {
      logger.warn("Backend not available:", error);
      setChats([]);
      setError(
        "Backend service is currently unavailable. Please try again later."
      );
    } finally {
      setSidebarLoading(false);
      setIsLoading(false);
    }
  };
  const handleNewChat = useCallback(async () => {
    try {
      setSidebarLoading(true);
      setIsLoading(true);
      const response = await requestNewChat();
      logger.log("API response createChat:", response);
      if (response.success && response.data) {
        const newChat = response.data;
        putOnTop(newChat);
        setCurrentChatId(newChat.id);
        setMessages([]);
        logger.log("New chat created:", newChat);
        if (isMobile) setSidebarOpen(false);
      } else {
        setError("Failed to create new chat");
      }
    } catch (error) {
      logger.error("Error creating new chat:", error);
      setError("Failed to create new chat");
    } finally {
      setSidebarLoading(false);
      setIsLoading(false);
    }
  }, [isMobile, requestNewChat, putOnTop]);

  const handleChatSelect = async (chatId) => {
    try {
      setCurrentChatId(chatId);
      setChatMessageLoading(true);
      setIsLoading(true);
      setMessages([]);

      const response = await aiAssistantService.getChatDetails(chatId);
      logger.log("API response getChatDetails:", response);

      if (response.success && response.data) {
        const chatData = response.data;
        const messages = chatData.messages || [];
        logger.log("Loading messages for chat:", chatId, messages);
        setMessages(messages);
      } else {
        logger.warn(
          "Could not load chat from backend:",
          response.error || "Unknown error"
        );
        setMessages([]);
        setError("Failed to load chat messages");
      }

      if (isMobile) setSidebarOpen(false);
    } catch (error) {
      logger.error("Error loading chat:", error);
      setMessages([]);
      setError("Failed to load chat messages");
      if (isMobile) setSidebarOpen(false);
    } finally {
      setChatMessageLoading(false);
      setIsLoading(false);
    }
  };

  const handleSendMessage = async (messageContent) => {
    let chatId = currentChatId;
    setmessageLoading(true);
    setIsLoading(true);

    // Auto-create chat if none selected
    if (!chatId) {
      try {
        const response = await requestNewChat();
        if (response.success && response.data) {
          chatId = response.data.id;
          setCurrentChatId(chatId);
          putOnTop(response.data);
        } else {
          setError("Failed to create new chat");
          setmessageLoading(false);
          setIsLoading(false);
          return;
        }
      } catch (error) {
        setError("Failed to create new chat");
        setmessageLoading(false);
        setIsLoading(false);
        return;
      }
    }

    // Create optimistic user message UI
    const userMessage = {
      id: generateUniqueId("user_"),
      content: messageContent,
      is_from_user: true,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMessage]);

    try {
      const response = await aiAssistantService.sendMessage(
        chatId,
        messageContent
      );
      logger.log("API response sendMessage:", response);

      if (response.success && response.data) {
        const { chat_id, chat_title, user_message, assistant_message } =
          response.data;

        // Update chat title if returned (first message auto-title)
        if (chat_title) {
          setChats((prev) =>
            prev.map((c) =>
              c.id === chat_id ? { ...c, title: chat_title } : c
            )
          );
        }

        // Replace optimistic message with server messages
        setMessages((prev) => {
          const withoutTemp = prev.filter((msg) => msg.id !== userMessage.id);
          const newMessages = [...withoutTemp];

          if (user_message) {
            newMessages.push({
              ...user_message,
              id: user_message.id || generateUniqueId("server_user_"),
              is_from_user: user_message.role === "user",
            });
          }

          if (assistant_message) {
            newMessages.push({
              ...assistant_message,
              id: assistant_message.id || generateUniqueId("server_ai_"),
              is_from_user: assistant_message.role === "user",
            });
          }

          return newMessages;
        });
      } else {
        logger.warn("Backend API failed");
        setError(response.error || "Failed to send message");
        setMessages((prev) => prev.filter((msg) => msg.id !== userMessage.id));
      }
    } catch (error) {
      logger.warn("Backend not available:", error);
      setError("Backend service is currently unavailable");
      setMessages((prev) => prev.filter((msg) => msg.id !== userMessage.id));
    } finally {
      setmessageLoading(false);
      setIsLoading(false);
    }
  };

  const handleFileUpload = async (files, prompt = "") => {
    let chatId = currentChatId;
    setmessageLoading(true);
    setIsLoading(true);

    // Auto-create chat if none selected
    if (!chatId) {
      try {
        const response = await requestNewChat();
        if (response.success && response.data) {
          chatId = response.data.id;
          setCurrentChatId(chatId);
          putOnTop(response.data);
        } else {
          setError("Failed to create new chat");
          setmessageLoading(false);
          setIsLoading(false);
          return;
        }
      } catch (error) {
        setError("Failed to create new chat");
        setmessageLoading(false);
        setIsLoading(false);
        return;
      }
    }

    // Process each file sequentially
    const fileArray = Array.isArray(files) ? files : [files];
    let successCount = 0;
    const failures = [];

    for (let i = 0; i < fileArray.length; i++) {
      const file = fileArray[i];
      const filePrompt = i === 0 ? prompt : ""; // Only use prompt for first file

      // Show the attachment straight away, while the reply is being written.
      const pending = {
        id: generateUniqueId("user_"),
        role: "user",
        is_from_user: true,
        content: filePrompt.trim() || "Please explain this file.",
        file_metadata: { filename: file.name, content_type: file.type, size: file.size },
        preview: file.type.startsWith("image/") ? URL.createObjectURL(file) : undefined,
        created_at: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, pending]);
      const dropPending = (list) => list.filter((msg) => msg.id !== pending.id);

      try {
        const response = await aiAssistantService.uploadImage(
          chatId,
          file,
          filePrompt
        );
        logger.log(
          `API response uploadImage (${i + 1}/${fileArray.length}):`,
          response
        );

        if (response.success && response.data) {
          const { chat_title, user_message, assistant_message } = response.data;
          if (chat_title) {
            setChats((prev) =>
              prev.map((c) => (c.id === chatId ? { ...c, title: chat_title } : c))
            );
          }

          // Add both messages to the chat
          setMessages((prev) => {
            const newMessages = dropPending(prev);

            if (user_message) {
              newMessages.push({
                ...user_message,
                preview: pending.preview,
                id: user_message.id || generateUniqueId("server_user_"),
                is_from_user: user_message.role === "user",
              });
            }

            if (assistant_message) {
              newMessages.push({
                ...assistant_message,
                id: assistant_message.id || generateUniqueId("server_ai_"),
                is_from_user: assistant_message.role === "user",
              });
            }

            return newMessages;
          });

          successCount++;
        } else {
          logger.warn(`File upload failed for ${file.name}:`, response.error);
          setMessages(dropPending);
          failures.push(`${file.name}: ${response.error}`);
        }
      } catch (error) {
        logger.error(`Error uploading file ${file.name}:`, error);
        setMessages(dropPending);
        failures.push(`${file.name}: the file could not be sent`);
      }
    }

    // Show summary message
    if (failures.length > 0) {
      setError(failures.join(" | "));
    }

    // Reload chats to update last_message_at
    if (successCount > 0) {
      loadChats();
    }

    setmessageLoading(false);
    setIsLoading(false);
  };

  const handleDeleteChat = async (chatIdToDelete) => {
    setIsLoading(true);
    setSidebarLoading(true);
    try {
      const response = await aiAssistantService.deleteChat(chatIdToDelete);

      if (response.success) {
        setChats((prev) => prev.filter((chat) => chat.id !== chatIdToDelete));

        if (currentChatId === chatIdToDelete) {
          setCurrentChatId(null);
          setMessages([]);
        }
      } else {
        setError(response.error || "Failed to delete chat");
      }
    } catch (error) {
      logger.error("Error deleting chat:", error);
      setError("Failed to delete chat");
    } finally {
      setIsLoading(false);
      setSidebarLoading(false);
    }
  };

  const handleEditTitle = async (chatId) => {
    const newTitle = prompt("Enter new chat title:");
    if (newTitle && newTitle.trim()) {
      try {
        const response = await aiAssistantService.updateChat(chatId, {
          title: newTitle.trim(),
        });

        if (response.success) {
          setChats((prev) =>
            prev.map((chat) =>
              chat.id === chatId ? { ...chat, title: newTitle.trim() } : chat
            )
          );
        } else {
          setError(response.error || "Failed to update chat title");
        }
      } catch (error) {
        logger.error("Error updating chat title:", error);
        setError("Failed to update chat title");
      }
    }
  };
  const handleToggleSidebar = useCallback(() => {
    setSidebarOpen(!sidebarOpen);
  }, [sidebarOpen]);

  // Enhanced animations and transitions
  useEffect(() => {
    const handleKeyboard = (e) => {
      // Keyboard shortcuts for better UX
      if (e.ctrlKey || e.metaKey) {
        switch (e.key) {
          case "n":
            e.preventDefault();
            handleNewChat();
            break;
          case "/":
            e.preventDefault();
            // Focus on input if chat is open
            if (currentChatId) {
              const inputElement = document.querySelector(
                'textarea, input[type="text"]'
              );
              inputElement?.focus();
            }
            break;
          case "b":
            e.preventDefault();
            handleToggleSidebar();
            break;
        }
      }

      // ESC to close sidebar on mobile
      if (e.key === "Escape" && isMobile && sidebarOpen) {
        setSidebarOpen(false);
      }
    };
    document.addEventListener("keydown", handleKeyboard);
    return () => document.removeEventListener("keydown", handleKeyboard);
  }, [
    currentChatId,
    isMobile,
    sidebarOpen,
    handleNewChat,
    handleToggleSidebar,
  ]);

  // Dropping a file anywhere on the conversation attaches it.
  const hasFiles = (event) => Array.from(event.dataTransfer?.types || []).includes("Files");
  const dropZone = {
    onDragOver: (event) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      setDragging(true);
    },
    onDragLeave: (event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setDragging(false);
    },
    onDrop: (event) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      setDragging(false);
      attachments.add(event.dataTransfer.files);
    },
  };

  const title = chats.find((chat) => chat.id === currentChatId)?.title || "New chat";
  const sidebar = (
    <ChatSidebar
      chats={chats}
      currentChatId={currentChatId}
      onChatSelect={handleChatSelect}
      onNewChat={handleNewChat}
      onDeleteChat={handleDeleteChat}
      onEditChat={handleEditTitle}
      isLoading={sidebarLoading}
    />
  );

  return (
    <Box sx={{ height: "100dvh", display: "flex", flexDirection: "column", backgroundColor: colors.paper }}>
      <NavBar />

      <Box sx={{ flex: 1, minHeight: 0, display: "flex", borderTop: `1px solid ${colors.line}` }}>
        {isMobile ? (
          <Drawer anchor="left" open={sidebarOpen} onClose={() => setSidebarOpen(false)} PaperProps={{ sx: { width: 280 } }}>
            {sidebar}
          </Drawer>
        ) : (
          sidebarOpen && (
            <Box sx={{ width: 260, flexShrink: 0, borderRight: `1px solid ${colors.line}` }}>{sidebar}</Box>
          )
        )}

        <Box component="main" {...dropZone} sx={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", position: "relative" }}>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1, px: 1.5, py: 0.75, borderBottom: `1px solid ${colors.line}` }}>
            <IconButton onClick={handleToggleSidebar} aria-label={sidebarOpen ? "Hide chats" : "Show chats"} sx={{ color: colors.primary }}>
              <MenuIcon />
            </IconButton>
            <Typography noWrap sx={{ fontWeight: 700, color: colors.ink }}>{title}</Typography>
          </Box>

          <ChatMessages
            messages={messages}
            loadingChat={chatMessageLoading}
            replying={messageLoading}
            onAsk={handleSendMessage}
            onAttach={() => fileInput.current?.click()}
          />
          <ChatInput
            onSendMessage={handleSendMessage}
            onFileUpload={handleFileUpload}
            attachments={attachments}
            inputRef={fileInput}
            busy={isLoading}
          />

          {dragging && (
            <Box sx={{ position: "absolute", inset: 8, zIndex: 5, display: "grid", placeItems: "center", pointerEvents: "none", backgroundColor: "rgba(230, 242, 240, 0.94)", border: `2px dashed ${colors.primary}`, borderRadius: `${radius.panel}px` }}>
              <Typography sx={{ fontSize: type.lg, fontWeight: 700, color: colors.primaryDark }}>
                Drop your report to attach it
              </Typography>
            </Box>
          )}
        </Box>
      </Box>

      <Snackbar open={Boolean(error)} autoHideDuration={8000} onClose={() => setError(null)} anchorOrigin={{ vertical: "top", horizontal: "center" }}>
        <Alert severity="error" onClose={() => setError(null)}>{error}</Alert>
      </Snackbar>
    </Box>
  );
}

export default AIAssistant;
