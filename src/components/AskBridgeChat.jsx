import { useEffect, useRef, useState } from "react";
import {
  Send,
  Plus,
  History,
  X,
  Loader2,
  MessageCircle,
  UserRound,
  ArrowUpRight,
} from "lucide-react";

import { auth } from "../firebase";

export default function AskBridgeChat({ apiBase }) {
  const [conversation, setConversation] = useState(null);
  const [conversations, setConversations] = useState([]);
  const [messages, setMessages] = useState([]);
  const [user, setUser] = useState(null);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [error, setError] = useState("");

  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);
    const busyRef = useRef(false);
    const messageCounterRef = useRef(0);

  const baseUrl = String(apiBase || "").replace(/\/+$/, "");

  const suggestions = [
    "Help me find local events",
    "I'm looking for volunteer opportunities",
    "Help me connect with local businesses",
    "I'm looking for community resources",
  ];

  // ==================================================
  // AUTHENTICATED API REQUEST
  // ==================================================

  async function apiRequest(path, options = {}) {
    if (!auth.currentUser) {
      throw new Error("Please sign in to continue.");
    }

    const token = await auth.currentUser.getIdToken();

    const response = await fetch(`${baseUrl}${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        ...options.headers,
      },
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok || !data.success) {
      throw new Error(data.error || "Something went wrong. Please try again.");
    }

    return data;
  }

  // ==================================================
  // LOAD CONVERSATION HISTORY
  // ==================================================

  async function loadConversations() {
    const data = await apiRequest("/api/ask-bridge/conversations");

    setConversations(data.conversations || []);

    return data.conversations || [];
  }

  // ==================================================
  // OPEN EXISTING CONVERSATION
  // ==================================================

  async function openConversation(conversationId) {
    const data = await apiRequest(
      `/api/ask-bridge/conversations/${encodeURIComponent(conversationId)}`,
    );

    setConversation(data.conversation);
    setMessages(data.messages || []);
    setUser(data.user || null);
    setHistoryOpen(false);
  }

  // ==================================================
  // INITIAL LOAD
  // ==================================================

  useEffect(() => {
    let active = true;

    const unsubscribe = auth.onAuthStateChanged(async (firebaseUser) => {
      if (!active) return;

      setLoading(true);
      setConversation(null);
      setMessages([]);
      setConversations([]);
      setUser(null);
      setError("");

      if (!firebaseUser) {
        setLoading(false);
        return;
      }

      try {
        const data = await apiRequest("/api/ask-bridge/conversations");

        if (active) {
          setConversations(data.conversations || []);
        }
      } catch (err) {
        if (active) {
          setError(err.message);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [baseUrl]);

  // ==================================================
  // SCROLL TO LATEST MESSAGE
  // ==================================================

  useEffect(() => {
    if (messages.length || sending) {
      messagesEndRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
    }
  }, [messages, sending]);

  // ==================================================
  // NEW CONVERSATION
  // ==================================================

  function startNewConversation() {
    if (busyRef.current) return;

    setConversation(null);
    setMessages([]);
    setInput("");
    setError("");
    setHistoryOpen(false);

    inputRef.current?.focus();
  }

  // ==================================================
  // SELECT PREVIOUS CONVERSATION
  // ==================================================

  async function selectConversation(conversationId) {
    if (busyRef.current) return;

    busyRef.current = true;
    setLoading(true);
    setError("");

    try {
      await openConversation(conversationId);
    } catch (err) {
      setError(err.message);
    } finally {
      busyRef.current = false;
      setLoading(false);
    }
  }

  // ==================================================
  // SEND MESSAGE
  // ==================================================

  async function sendMessage(value = input) {
    const text = String(value || "").trim();

    if (!text || text.length > 4000 || busyRef.current || loading) {
      return;
    }

    busyRef.current = true;
    setSending(true);
    setError("");
    setInput("");

 messageCounterRef.current += 1;
 const temporaryId = `temporary-${messageCounterRef.current}`;

    let activeConversation = conversation;

    setMessages((previous) => [
      ...previous,
      {
        messageId: temporaryId,
        sender: "User",
        message: text,
        processingStatus: "Processing",
        createdAt: new Date().toISOString(),
      },
    ]);

    try {
      // Create an Airtable conversation only when
      // the user sends their first message.

      if (!activeConversation) {
        const created = await apiRequest("/api/ask-bridge/conversations", {
          method: "POST",
          body: JSON.stringify({}),
        });

        activeConversation = created.conversation;

        setConversation(activeConversation);
        setUser(created.user || null);
      }

      // Send message to Bridge.

      const result = await apiRequest(
        `/api/ask-bridge/conversations/${encodeURIComponent(
          activeConversation.conversationId,
        )}/messages`,
        {
          method: "POST",
          body: JSON.stringify({
            message: text,
          }),
        },
      );

      setConversation(result.conversation);

      if (result.user) {
        setUser(result.user);
      }

      setMessages((previous) => [
        ...previous.filter((item) => item.messageId !== temporaryId),
        result.userMessage,
        result.assistantMessage,
      ]);

      // Refresh history without blocking the reply.

      loadConversations().catch(() => {});
    } catch (err) {
      setError(err.message);

      // Recover saved messages if the server
      // processed part of the request.

      let recovered = false;

      if (activeConversation?.conversationId) {
        try {
          await openConversation(activeConversation.conversationId);

          recovered = true;
        } catch {
          // Preserve local message if recovery fails.
        }
      }

      if (!recovered) {
        setMessages((previous) =>
          previous.map((item) =>
            item.messageId === temporaryId
              ? {
                  ...item,
                  processingStatus: "Failed",
                }
              : item,
          ),
        );
      }
    } finally {
      busyRef.current = false;
      setSending(false);
    }
  }

  // ==================================================
  // USER INFORMATION
  // ==================================================

  const displayName = user?.fullName || auth.currentUser?.displayName || "You";

  const profilePhoto = user
    ? user.profilePhoto || ""
    : auth.currentUser?.photoURL || "";

  const isBusy = sending || loading;

  // ==================================================
  // CHAT INTERFACE
  // ==================================================

  return (
    <section className="relative w-full overflow-hidden rounded-[24px] border border-slate-200 bg-white shadow-sm">
      {/* Header */}

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-4 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#071A4A] text-white">
            <MessageCircle size={22} />
          </div>

          <div>
            <h2 className="text-lg font-bold text-[#071A4A]">Ask Bridge</h2>

            <p className="text-xs text-slate-500">
              Discover. Connect. Explore.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={isBusy}
            onClick={() => setHistoryOpen(!historyOpen)}
            className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50 disabled:opacity-50"
          >
            <History size={17} />
            <span className="hidden sm:inline">History</span>
          </button>

          <button
            type="button"
            disabled={isBusy}
            onClick={startNewConversation}
            className="flex items-center gap-2 rounded-xl bg-[#071A4A] px-3 py-2 text-sm font-semibold text-white transition hover:bg-[#122d68] disabled:opacity-50"
          >
            <Plus size={17} />
            New chat
          </button>
        </div>
      </div>

      {/* Main area */}

      <div className="relative flex min-h-[460px]">
        {/* Conversation history */}

        {historyOpen && (
          <aside className="absolute inset-y-0 left-0 z-20 w-[270px] max-w-[85%] overflow-y-auto border-r border-slate-200 bg-white p-4 shadow-lg">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#071A4A]">
                Your conversations
              </h3>

              <button
                type="button"
                aria-label="Close history"
                onClick={() => setHistoryOpen(false)}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
              >
                <X size={18} />
              </button>
            </div>

            {conversations.length === 0 ? (
              <p className="text-sm text-slate-500">
                No previous conversations yet.
              </p>
            ) : (
              <div className="space-y-2">
                {conversations.map((item) => (
                  <button
                    type="button"
                    key={item.conversationId}
                    disabled={isBusy}
                    onClick={() => selectConversation(item.conversationId)}
                    className={`w-full rounded-xl border p-3 text-left transition hover:bg-slate-50 ${
                      conversation?.conversationId === item.conversationId
                        ? "border-blue-200 bg-blue-50"
                        : "border-slate-200"
                    }`}
                  >
                    <p className="truncate text-sm font-semibold text-slate-700">
                      {item.title || "New conversation"}
                    </p>

                    {item.lastMessageAt && (
                      <p className="mt-1 text-xs text-slate-400">
                        {new Date(item.lastMessageAt).toLocaleDateString()}
                      </p>
                    )}
                  </button>
                ))}
              </div>
            )}
          </aside>
        )}

        <div className="flex min-w-0 flex-1 flex-col">
          {/* Message area */}

          <div className="h-[420px] overflow-y-auto px-4 py-6 sm:px-8">
            {loading ? (
              <div className="flex h-full items-center justify-center gap-2 text-sm text-slate-500">
                <Loader2 size={20} className="animate-spin" />
                Loading Bridge...
              </div>
            ) : messages.length === 0 ? (
              /* Welcome screen */

              <div className="mx-auto flex min-h-full max-w-2xl flex-col items-center justify-center">
                <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-[#071A4A]">
                  <MessageCircle size={29} />
                </div>

                <h3 className="text-center text-xl font-bold text-[#071A4A] sm:text-2xl">
                  What can we help you with today?
                </h3>

                <p className="mt-2 max-w-md text-center text-sm leading-relaxed text-slate-500">
                  Ask Bridge about local people, activities, organizations,
                  resources, and opportunities.
                </p>

                <div className="mt-6 grid w-full grid-cols-1 gap-2 sm:grid-cols-2">
                  {suggestions.map((suggestion) => (
                    <button
                      type="button"
                      key={suggestion}
                      onClick={() => sendMessage(suggestion)}
                      className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-4 py-3 text-left text-sm font-medium text-slate-600 transition hover:border-blue-200 hover:bg-blue-50"
                    >
                      {suggestion}

                      <ArrowUpRight
                        size={16}
                        className="shrink-0 text-slate-400"
                      />
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              /* Conversation messages */

              <div className="mx-auto max-w-3xl space-y-5">
                {messages.map((item) => {
                  const isUser = item.sender === "User";

                  return (
                    <div
                      key={item.messageId}
                      className={`flex items-start gap-3 ${
                        isUser ? "flex-row-reverse" : "flex-row"
                      }`}
                    >
                      {/* Avatar */}

                      <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-slate-100 text-slate-500">
                        {isUser ? (
                          profilePhoto ? (
                            <img
                              src={profilePhoto}
                              alt=""
                              className="h-full w-full object-cover"
                              referrerPolicy="no-referrer"
                            />
                          ) : (
                            <UserRound size={19} />
                          )
                        ) : (
                          <div className="flex h-full w-full items-center justify-center bg-[#071A4A] text-white">
                            <MessageCircle size={18} />
                          </div>
                        )}
                      </div>

                      {/* Message bubble */}

                      <div
                        className={`max-w-[85%] ${
                          isUser ? "text-right" : "text-left"
                        }`}
                      >
                        <p className="mb-1 text-xs font-semibold text-slate-500">
                          {isUser ? displayName : "Bridge"}
                        </p>

                        <div
                          className={`whitespace-pre-wrap break-words rounded-2xl px-4 py-3 text-left text-sm leading-relaxed ${
                            isUser
                              ? "rounded-tr-sm bg-[#071A4A] text-white"
                              : "rounded-tl-sm bg-slate-100 text-slate-700"
                          }`}
                        >
                          {item.message}
                        </div>

                        {item.processingStatus === "Failed" && (
                          <p className="mt-1 text-xs text-red-500">
                            Message could not be fully processed.
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}

                {sending && (
                  <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#071A4A] text-white">
                      <MessageCircle size={18} />
                    </div>

                    <div className="flex items-center gap-2 rounded-2xl bg-slate-100 px-4 py-3 text-sm text-slate-500">
                      <Loader2 size={16} className="animate-spin" />
                      Bridge is thinking...
                    </div>
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>
            )}
          </div>

          {/* Error message */}

          {error && (
            <div className="mx-4 mb-3 flex items-start justify-between gap-3 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm text-red-700">
              <span>{error}</span>

              <button
                type="button"
                aria-label="Dismiss error"
                onClick={() => setError("")}
              >
                <X size={17} />
              </button>
            </div>
          )}

          {/* Message input */}

          <div className="border-t border-slate-100 px-4 py-4 sm:px-6">
            <form
              onSubmit={(event) => {
                event.preventDefault();
                sendMessage();
              }}
              className="mx-auto flex max-w-3xl items-end gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-2 transition focus-within:border-blue-300"
            >
              <textarea
                ref={inputRef}
                rows={1}
                maxLength={4000}
                value={input}
                disabled={isBusy}
                placeholder="Ask Bridge anything..."
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={(event) => {
                  if (
                    event.key === "Enter" &&
                    !event.shiftKey &&
                    !event.nativeEvent.isComposing
                  ) {
                    event.preventDefault();
                    sendMessage();
                  }
                }}
                className="max-h-32 min-h-[44px] flex-1 resize-y bg-transparent px-3 py-3 text-sm text-slate-800 outline-none placeholder:text-slate-400"
              />

              <button
                type="submit"
                aria-label="Send message"
                disabled={!input.trim() || isBusy}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#071A4A] text-white transition hover:bg-[#122d68] disabled:cursor-not-allowed disabled:opacity-40"
              >
                {sending ? (
                  <Loader2 size={19} className="animate-spin" />
                ) : (
                  <Send size={19} />
                )}
              </button>
            </form>

            <p className="mt-2 text-center text-[11px] text-slate-400">
              Bridge is here to help you explore your community.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
