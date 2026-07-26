import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MessageCircle, X, Send } from "lucide-react";

export interface ChatMessage {
  id: string;
  playerId: string;
  playerName: string;
  text: string;
  at: number; // timestamp ms
  /** System messages are shown in red and not attributed to a player. */
  kind?: "system-leave" | "system-ban" | "system-transfer";
}

interface ChatPanelProps {
  messages: ChatMessage[];
  onSend: (text: string) => void;
  myPlayerId: string | null;
}

export function ChatPanel({ messages, onSend, myPlayerId }: ChatPanelProps) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [unread, setUnread] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const prevLen = useRef(messages.length);

  // Count unread when closed
  useEffect(() => {
    if (!open && messages.length > prevLen.current) {
      setUnread((u) => u + (messages.length - prevLen.current));
    }
    prevLen.current = messages.length;
  }, [messages, open]);

  // Reset unread + scroll to bottom when opened
  useEffect(() => {
    if (open) {
      setUnread(0);
      setTimeout(() => {
        listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
      }, 50);
    }
  }, [open]);

  // Auto-scroll on new messages when open
  useEffect(() => {
    if (open && listRef.current) {
      listRef.current.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
    }
  }, [messages, open]);

  const handleSend = () => {
    const t = text.trim();
    if (!t) return;
    onSend(t);
    setText("");
  };

  return (
    <>
      {/* Toggle button with unread badge */}
      <div className="relative">
        <button
          className="flex items-center justify-center w-9 h-9 rounded-md border border-border/60 bg-card/80 hover:bg-card text-foreground transition-colors"
          onClick={() => setOpen((v) => !v)}
          aria-label="Sohbet"
          data-testid="button-chat"
        >
          {open ? <X className="w-4 h-4" /> : <MessageCircle className="w-4 h-4" />}
        </button>
        {!open && unread > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] rounded-full bg-primary text-background text-[10px] font-bold flex items-center justify-center px-0.5">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </div>

      {/* Backdrop + Panel are portaled to <body>. GameHeader applies
          backdrop-blur, and any filter/backdrop-filter on an ancestor makes
          that ancestor the containing block for `position: fixed`
          descendants — so without the portal, "fixed bottom-2 right-2" was
          resolving against the thin header bar instead of the viewport,
          squashing the whole panel down to just the input row. */}
      {createPortal(
        <>
          {/* Backdrop */}
          {open && (
            <div
              className="fixed inset-0 z-40 bg-black/20"
              onClick={() => setOpen(false)}
            />
          )}

          {/* Panel */}
          {/* Height is capped relative to the viewport (not a fixed px value) so on
              shorter screens/windows the whole panel — header and message list
              included — stays within view instead of the top being clipped off
              above the viewport, which used to leave only the input row visible. */}
          <div
            className={`fixed bottom-2 right-2 sm:right-4 z-50 w-72 max-w-[calc(100vw-1rem)] bg-background/95 border border-border rounded-lg shadow-2xl flex flex-col
              transition-transform duration-300 ease-in-out
              ${open ? "translate-y-0" : "translate-y-[calc(100%+0.5rem)]"}`}
            style={{ height: "min(420px, 70vh)" }}
          >
            {/* Header */}
            <div className="flex items-center justify-between px-3 py-2.5 border-b border-border bg-card/60 rounded-t-lg shrink-0">
              <span className="font-serif text-primary text-sm tracking-wider">SOHBET</span>
              <button className="p-1 rounded hover:bg-border/60 text-muted-foreground" onClick={() => setOpen(false)}>
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Messages */}
            <div ref={listRef} className="flex-1 min-h-0 overflow-y-auto px-3 py-2 flex flex-col gap-1.5">
              {messages.length === 0 && (
                <p className="text-xs text-muted-foreground text-center py-6">Henüz mesaj yok.</p>
              )}
              {messages.map((m) => {
                const isSystem = !!m.kind;
                const isMe = m.playerId === myPlayerId;
                if (isSystem) {
                  return (
                    <div key={m.id} className="flex justify-center">
                      <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium
                        ${m.kind === "system-ban"
                          ? "bg-destructive/15 text-destructive"
                          : m.kind === "system-transfer"
                          ? "bg-primary/15 text-primary"
                          : "bg-destructive/10 text-destructive/90"
                        }`}>
                        {m.text}
                      </span>
                    </div>
                  );
                }
                return (
                  <div key={m.id} className={`flex flex-col ${isMe ? "items-end" : "items-start"}`}>
                    {!isMe && (
                      <span className="text-[10px] text-muted-foreground mb-0.5 ml-1">{m.playerName}</span>
                    )}
                    <div
                      className={`max-w-[85%] rounded-xl px-2.5 py-1.5 text-xs leading-snug
                        ${isMe
                          ? "bg-primary/20 text-primary rounded-tr-sm"
                          : "bg-border/50 text-foreground rounded-tl-sm"
                        }`}
                    >
                      {m.text}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Input */}
            <div className="border-t border-border px-2 py-2 flex gap-2 shrink-0 rounded-b-lg">
              <input
                className="flex-1 bg-card/60 border border-border/60 rounded-md px-2.5 py-1.5 text-xs text-foreground placeholder:text-muted-foreground outline-none focus:border-primary/50 transition-colors"
                placeholder="Mesaj yaz..."
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSend(); } }}
                maxLength={200}
                data-testid="input-chat"
              />
              <button
                className="flex items-center justify-center w-8 h-8 rounded-md bg-primary/20 hover:bg-primary/30 text-primary transition-colors disabled:opacity-40"
                onClick={handleSend}
                disabled={!text.trim()}
                data-testid="button-chat-send"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </>,
        document.body,
      )}
    </>
  );
}
