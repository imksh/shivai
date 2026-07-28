import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import 'react-native-get-random-values';
import { v4 as uuidv4 } from 'uuid';

export interface Message {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  attachedMedia?: {
    type: string;
    path: string;
    name: string;
  };
}

export interface ChatSession {
  id: string;
  title: string;
  messages: Message[];
  pinned: boolean;
  createdAt: number;
  updatedAt: number;
}

interface ChatState {
  sessions: ChatSession[];
  activeSessionId: string | null;
  isGenerating: boolean;
  
  createSession: (initialMessage?: Message) => string;
  switchSession: (id: string) => void;
  deleteSession: (id: string) => void;
  pinSession: (id: string, pinned: boolean) => void;
  renameSession: (id: string, title: string) => void;
  clearAllSessions: () => void;
  
  addMessage: (message: Message) => void;
  updateLastMessage: (content: string, sessionId?: string | null) => void;
  setIsGenerating: (isGenerating: boolean) => void;
  clearChat: () => void; // Clears current chat messages
}

export const useChatStore = create<ChatState>()(
  persist(
    (set, get) => ({
      sessions: [],
      activeSessionId: null,
      isGenerating: false,

      createSession: (initialMessage) => {
        const newSessionId = uuidv4();
        const title = initialMessage?.content 
          ? initialMessage.content.split(' ').slice(0, 4).join(' ') + '...'
          : 'New Chat';
          
        const newSession: ChatSession = {
          id: newSessionId,
          title,
          messages: initialMessage ? [initialMessage] : [],
          pinned: false,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };

        set((state) => ({
          sessions: [newSession, ...state.sessions],
          activeSessionId: newSessionId,
        }));
        
        return newSessionId;
      },

      switchSession: (id) => set({ activeSessionId: id }),

      deleteSession: (id) => set((state) => {
        const newSessions = state.sessions.filter(s => s.id !== id);
        return {
          sessions: newSessions,
          activeSessionId: state.activeSessionId === id 
            ? (newSessions[0]?.id || null) 
            : state.activeSessionId,
        };
      }),

      pinSession: (id, pinned) => set((state) => ({
        sessions: state.sessions.map(s => s.id === id ? { ...s, pinned } : s)
      })),

      renameSession: (id, title) => set((state) => ({
        sessions: state.sessions.map(s => s.id === id ? { ...s, title } : s)
      })),

      clearAllSessions: () => set({ sessions: [], activeSessionId: null }),

      addMessage: (message) => set((state) => {
        let activeId = state.activeSessionId;
        let sessions = [...state.sessions];

        if (!activeId) {
           activeId = uuidv4();
           const title = message.content.split(' ').slice(0, 4).join(' ') + '...';
           sessions.unshift({
             id: activeId,
             title,
             messages: [message],
             pinned: false,
             createdAt: Date.now(),
             updatedAt: Date.now(),
           });
        } else {
           sessions = sessions.map(s => {
             if (s.id === activeId) {
               // Update title if it's still 'New Chat'
               const newTitle = (s.title === 'New Chat' && message.role === 'user')
                  ? message.content.split(' ').slice(0, 4).join(' ') + '...'
                  : s.title;
               return { 
                 ...s, 
                 messages: [...s.messages, message], 
                 updatedAt: Date.now(),
                 title: newTitle
               };
             }
             return s;
           });
        }

        return { sessions, activeSessionId: activeId };
      }),

      updateLastMessage: (content, sessionId) => set((state) => {
        const targetSessionId = sessionId || state.activeSessionId;
        if (!targetSessionId) return state;
        
        const sessions = state.sessions.map(s => {
          if (s.id === targetSessionId) {
            const newMessages = [...s.messages];
            if (newMessages.length > 0) {
              newMessages[newMessages.length - 1] = {
                ...newMessages[newMessages.length - 1],
                content
              };
            }
            return { ...s, messages: newMessages, updatedAt: Date.now() };
          }
          return s;
        });
        
        return { sessions };
      }),

      setIsGenerating: (isGenerating) => set({ isGenerating }),
      
      clearChat: () => set((state) => {
        if (!state.activeSessionId) return state;
        const sessions = state.sessions.map(s => 
          s.id === state.activeSessionId ? { ...s, messages: [], updatedAt: Date.now() } : s
        );
        return { sessions, isGenerating: false };
      }),
    }),
    {
      name: 'chat-storage',
      storage: createJSONStorage(() => AsyncStorage),
    }
  )
);
