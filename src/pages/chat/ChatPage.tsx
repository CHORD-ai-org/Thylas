import { useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { routes } from '../../lib/routes';
import { conversationById, openConversation, useChat } from '../../state/chat';
import { ChatCore } from './ChatCore';
import s from './chat.module.css';

/**
 * Independent Chat / Thread surface: one serene full-bleed canvas beside the
 * App Rail (no second left sidebar, no permanent right column). Thread
 * switching and Purpose Space open on demand from the minimal header.
 */
export function ChatPage() {
  const state = useChat();
  const navigate = useNavigate();
  const { conversationId } = useParams();

  useEffect(() => {
    if (conversationId && conversationById(state, conversationId)) {
      if (state.activeId !== conversationId) openConversation(conversationId);
      return;
    }
    if (conversationId && !conversationById(state, conversationId)) {
      navigate(routes.chat(), { replace: true });
    }
  }, [conversationId, state, navigate]);

  return (
    <div className={s.page} data-chat-page>
      <ChatCore
        onSelectThread={(id) => navigate(routes.chatConversation(id))}
        onClearRoute={() => navigate(routes.chat(), { replace: true })}
      />
    </div>
  );
}
