import React, { useEffect, useRef, useState } from 'react';
import { MessageSquare, Send } from 'lucide-react';
import { ChatMessage } from '../shared/types';

interface VillageChatProps {
  title?: string;
  subtitle?: string;
  messages: ChatMessage[];
  myPlayerId?: string | null;
  typingName?: string | null;
  disabled?: boolean;
  placeholder?: string;
  onSend: (text: string) => void;
  compact?: boolean;
}

export const VillageChat: React.FC<VillageChatProps> = ({
  title = 'Group Chat',
  subtitle,
  messages,
  myPlayerId,
  typingName,
  disabled = false,
  placeholder = 'Write a message...',
  onSend,
  compact = false,
}) => {
  const [draft, setDraft] = useState('');
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, typingName]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || disabled) return;
    onSend(text);
    setDraft('');
  };

  return (
    <div className="flex flex-col overflow-hidden rounded-xl border border-[#222C40] bg-[#080C15]/92">
      <div className="flex items-center justify-between border-b border-[#1A2233] px-4 py-2.5">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-3.5 w-3.5 text-[#C43E49]" />
          <span className="text-xs font-semibold text-[#EAE6DF]">{title}</span>
        </div>
        {subtitle && <span className="text-[11px] text-[#7D8799]">{subtitle}</span>}
      </div>

      <div
        className={`flex-1 space-y-2.5 overflow-y-auto px-3.5 py-3 ${
          compact ? 'max-h-44 min-h-[120px]' : 'max-h-64 min-h-[168px]'
        }`}
      >
        {messages.length === 0 ? (
          <p className="py-6 text-center text-xs text-[#6F798F]">
            No messages yet. Say something to get the room talking.
          </p>
        ) : (
          messages.map((m) => {
            const isMine = Boolean(myPlayerId && m.senderId === myPlayerId);
            return (
              <div
                key={m.id}
                className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
              >
                <span className="mb-0.5 text-[11px] text-[#838DA0]">
                  {isMine ? 'You' : m.senderName}
                </span>
                <div
                  className={`max-w-[85%] rounded-lg px-3 py-2 text-xs leading-relaxed ${
                    isMine
                      ? 'border border-[#5F2830] bg-[#2D1419] text-[#F2E6E7]'
                      : 'border border-[#20293E] bg-[#101726] text-[#E4E8EF]'
                  }`}
                >
                  {m.text}
                </div>
              </div>
            );
          })
        )}

        {typingName && (
          <p className="text-[11px] italic text-[#98A2B3]">{typingName} is typing…</p>
        )}
        <div ref={endRef} />
      </div>

      <form onSubmit={submit} className="flex items-center gap-2 border-t border-[#1A2233] p-2.5">
        <input
          type="text"
          maxLength={220}
          disabled={disabled}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={disabled ? 'Chat unavailable right now' : placeholder}
          className="min-h-[40px] flex-1 rounded-lg border border-[#253047] bg-[#0D1320] px-3 text-xs text-[#EAE6DF] placeholder:text-[#5E687D] outline-none focus:border-[#9F2B34] disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={disabled || !draft.trim()}
          aria-label="Send message"
          className="flex h-[40px] w-[40px] shrink-0 items-center justify-center rounded-lg bg-[#9F2B34] text-[#F4F1EC] hover:bg-[#B2333D] disabled:opacity-40"
        >
          <Send className="h-3.5 w-3.5" />
        </button>
      </form>
    </div>
  );
};
