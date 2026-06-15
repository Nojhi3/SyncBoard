import { useState, useEffect, useRef } from 'react';
import { api } from './api';
import type { UserSession, RoomHistoryEntry, ChatMessage, CursorPosition, CanvasElement } from './types';
import { Canvas } from './components/Canvas';
import { Chat } from './components/Chat';
import { Client } from '@stomp/stompjs';
import SockJS from 'sockjs-client';
import confetti from 'canvas-confetti';
import { 
  Plus, LogIn, UserPlus, LogOut, Copy, Check, MessageSquare, 
  ChevronRight, Sparkles, AlertCircle, ArrowLeft, Loader2, Image as ImageIcon 
} from 'lucide-react';

export default function App() {
  // Authentication & Session States
  const [session, setSession] = useState<UserSession | null>(null);
  const [usernameInput, setUsernameInput] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [authMode, setAuthMode] = useState<'login' | 'signup' | 'guest'>('guest');
  const [authError, setAuthError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Room states
  const [currentRoom, setCurrentRoom] = useState<{ roomId: string; roomCode: string } | null>(null);
  const [roomHistory, setRoomHistory] = useState<RoomHistoryEntry[]>([]);
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);

  // Collaboration States
  const [stompClient, setStompClient] = useState<Client | null>(null);
  const [isWsConnected, setIsWsConnected] = useState(false);
  const [cursors, setCursors] = useState<Record<string, CursorPosition>>({});
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [activeParticipants, setActiveParticipants] = useState<string[]>([]);
  const [initialCanvasElements, setInitialCanvasElements] = useState<CanvasElement[]>([]);
  const [isChatOpen, setIsChatOpen] = useState(true);

  const lastCursorEmitRef = useRef<number>(0);

  // Auto-restore session from localStorage on mount
  useEffect(() => {
    const token = localStorage.getItem('syncboard_token');
    const storedUsername = localStorage.getItem('syncboard_username');
    const storedUserId = localStorage.getItem('syncboard_userid');
    const storedIsGuest = localStorage.getItem('syncboard_isguest');

    if (token && storedUsername && storedUserId) {
      const activeSession: UserSession = {
        token,
        username: storedUsername,
        userId: storedUserId,
        isGuest: storedIsGuest === 'true'
      };
      setSession(activeSession);
      fetchRoomHistory();
    }
  }, []);

  // Fetch Room History when user is logged in
  const fetchRoomHistory = async () => {
    try {
      const history = await api.getRoomHistory();
      setRoomHistory(history);
    } catch (e) {
      console.error('Failed to load room history', e);
    }
  };

  // Auth Handlers
  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setLoading(true);

    try {
      if (authMode === 'guest') {
        const data = await api.guestLogin(usernameInput);
        localStorage.setItem('syncboard_username', data.username);
        localStorage.setItem('syncboard_userid', data.userId);
        localStorage.setItem('syncboard_isguest', 'true');
        setSession({
          token: data.token,
          username: data.username,
          userId: data.userId,
          isGuest: true
        });
        confetti({ particleCount: 60, spread: 60, origin: { y: 0.8 } });
      } else if (authMode === 'signup') {
        await api.signup(usernameInput, emailInput, passwordInput);
        // Switch to login
        setAuthMode('login');
        setPasswordInput('');
        setAuthError('Registration successful! Please log in.');
      } else {
        const data = await api.login(emailInput, passwordInput);
        localStorage.setItem('syncboard_username', data.username);
        localStorage.setItem('syncboard_userid', data.userId);
        localStorage.setItem('syncboard_isguest', 'false');
        setSession({
          token: data.token,
          username: data.username,
          userId: data.userId,
          isGuest: false
        });
        confetti({ particleCount: 60, spread: 60, origin: { y: 0.8 } });
      }
    } catch (err: any) {
      setAuthError(err.message || 'Authentication failed');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (session) {
      fetchRoomHistory();
    }
  }, [session]);

  const handleLogout = () => {
    localStorage.clear();
    setSession(null);
    setCurrentRoom(null);
    if (stompClient) {
      stompClient.deactivate();
      setStompClient(null);
    }
  };

  // Room Handlers
  const handleCreateRoom = async () => {
    setLoading(true);
    try {
      const room = await api.createRoom();
      joinRoomSession(room.roomId, room.roomCode);
    } catch (e: any) {
      alert('Error creating room: ' + e.message);
    } finally {
      setLoading(false);
    }
  };

  const handleJoinRoom = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!joinCodeInput.trim()) return;

    setLoading(true);
    try {
      const room = await api.joinRoom(joinCodeInput.trim().toUpperCase());
      joinRoomSession(room.roomId, room.roomCode);
    } catch (e: any) {
      alert('Error joining room: ' + e.message);
    } finally {
      setLoading(false);
    }
  };

  const joinRoomSession = async (roomId: string, roomCode: string) => {
    setLoading(true);
    try {
      // Load board history (elements)
      const board = await api.getBoardData(roomId);
      const elements: CanvasElement[] = JSON.parse(board.boardData || '[]');
      setInitialCanvasElements(elements);

      // Load chat history
      const chats = await api.getChatHistory(roomId);
      setChatMessages(chats);

      setCurrentRoom({ roomId, roomCode });
      window.history.pushState({}, '', `/room/${roomCode}`); // Update URL to Google Meet style path
      setupWebsocket(roomCode);
      confetti({ particleCount: 80, spread: 80 });
    } catch (e: any) {
      alert('Failed to initialize room elements: ' + e.message);
    } finally {
      setLoading(false);
    }
  };

  const handleLeaveRoom = async () => {
    if (!currentRoom) return;
    
    // Notify peers first
    if (stompClient && stompClient.connected && session) {
      stompClient.publish({
        destination: `/app/room/${currentRoom.roomCode}`,
        body: JSON.stringify({
          type: 'LEAVE',
          userId: session.userId,
          username: session.username,
          payload: {}
        })
      });
    }

    try {
      await api.leaveRoom(currentRoom.roomId);
    } catch (e) {
      console.error('Error logging leave session', e);
    }

    if (stompClient) {
      stompClient.deactivate();
      setStompClient(null);
    }
    setIsWsConnected(false); // Reset WS state flag

    setCurrentRoom(null);
    window.history.pushState({}, '', '/'); // Revert URL back to home
    setCursors({});
    setChatMessages([]);
    setActiveParticipants([]);
    fetchRoomHistory();
  };

  // WebSockets Setup
  const setupWebsocket = (roomCode: string) => {
    if (!session) return;

    const token = session.token;
    
    // Setup SockJS and STOMP Client
    const client = new Client({
      brokerURL: 'ws://localhost:8080/ws-syncboard',
      webSocketFactory: () => new SockJS('http://localhost:8080/ws-syncboard'),
      connectHeaders: {
        'Authorization': `Bearer ${token}`
      },
      debug: (str) => console.log(str),
      reconnectDelay: 5000,
      heartbeatIncoming: 4000,
      heartbeatOutgoing: 4000
    });

    client.onConnect = () => {
      console.log('Connected to WebSocket!');
      setIsWsConnected(true);

      // Subscribe to room topic
      client.subscribe(`/topic/room/${roomCode}`, (message) => {
        const msg = JSON.parse(message.body);

        switch (msg.type) {
          case 'JOIN':
            // Add peer to participants list
            setActiveParticipants((prev) => {
              if (prev.includes(msg.username)) return prev;
              return [...prev, msg.username];
            });
            // Send back our presence to the peer who just joined
            client.publish({
              destination: `/app/room/${roomCode}`,
              body: JSON.stringify({
                type: 'PRESENCE_REPLY',
                userId: session.userId,
                username: session.username,
                payload: {}
              })
            });
            break;

          case 'PRESENCE_REPLY':
            setActiveParticipants((prev) => {
              if (prev.includes(msg.username)) return prev;
              return [...prev, msg.username];
            });
            break;

          case 'LEAVE':
            // Remove peer cursor & participant list entry
            setCursors((prev) => {
              const updated = { ...prev };
              delete updated[msg.userId];
              return updated;
            });
            setActiveParticipants((prev) => prev.filter(name => name !== msg.username));
            break;

          case 'CURSOR':
            setCursors((prev) => ({
              ...prev,
              [msg.userId]: {
                userId: msg.userId,
                username: msg.username,
                x: msg.payload.x,
                y: msg.payload.y
              }
            }));
            break;

          case 'CHAT_MSG':
            setChatMessages((prev) => [...prev, {
              id: Math.random().toString(),
              username: msg.username,
              message: msg.payload.message,
              sentAt: new Date().toISOString()
            }]);
            break;
        }
      });

      // Broadcast Join Event
      client.publish({
        destination: `/app/room/${roomCode}`,
        body: JSON.stringify({
          type: 'JOIN',
          userId: session.userId,
          username: session.username,
          payload: {}
        })
      });

      setActiveParticipants([session.username]);
    };

    client.onStompError = (frame) => {
      console.error('STOMP protocol error', frame);
    };

    client.activate();
    setStompClient(client);
  };

  // Broadcast cursor movements at throttled intervals (50ms)
  const handleCursorMove = (x: number, y: number) => {
    if (!stompClient || !stompClient.connected || !currentRoom || !session) return;

    const now = Date.now();
    if (now - lastCursorEmitRef.current < 50) return;
    lastCursorEmitRef.current = now;

    stompClient.publish({
      destination: `/app/room/${currentRoom.roomCode}`,
      body: JSON.stringify({
        type: 'CURSOR',
        userId: session.userId,
        username: session.username,
        payload: { x, y }
      })
    });
  };

  // Broadcast Chat messages
  const handleSendMessage = (message: string) => {
    if (!stompClient || !stompClient.connected || !currentRoom || !session) return;

    stompClient.publish({
      destination: `/app/room/${currentRoom.roomCode}`,
      body: JSON.stringify({
        type: 'CHAT_MSG',
        userId: session.userId,
        username: session.username,
        payload: {
          roomId: currentRoom.roomId,
          message
        }
      })
    });
  };

  // Save board changes locally & auto save to DB
  const handleElementsChanged = async (updatedElements: CanvasElement[]) => {
    if (!currentRoom) return;
    try {
      await api.saveBoardData(currentRoom.roomId, JSON.stringify(updatedElements));
    } catch (e) {
      console.error('Failed to auto-save canvas data', e);
    }
  };

  const copyRoomLink = () => {
    if (!currentRoom) return;
    const url = `${window.location.origin}/room/${currentRoom.roomCode}`;
    navigator.clipboard.writeText(url);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  // Read URL path or query parameter for room join codes
  useEffect(() => {
    const path = window.location.pathname;
    const pathMatch = path.match(/^\/room\/([A-Z0-9-]+)$/i);
    if (pathMatch) {
      const code = pathMatch[1];
      setJoinCodeInput(code.toUpperCase());
    } else {
      const params = new URLSearchParams(window.location.search);
      const code = params.get('code');
      if (code) {
        setJoinCodeInput(code.toUpperCase());
        window.history.replaceState({}, document.title, window.location.pathname);
      }
    }
  }, []);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans">
      {/* 1. Auth Page */}
      {!session ? (
        <div className="flex-1 flex flex-col items-center justify-center p-6 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-indigo-950 via-slate-950 to-black">
          <div className="w-full max-w-md bg-slate-900/40 border border-slate-800 p-8 rounded-3xl shadow-2xl backdrop-blur-md">
            
            {/* Header */}
            <div className="flex flex-col items-center mb-8 text-center">
              <div className="w-12 h-12 bg-gradient-to-tr from-indigo-500 to-violet-500 rounded-2xl flex items-center justify-center shadow-lg shadow-indigo-500/20 mb-4">
                <Sparkles className="w-6 h-6 text-white" />
              </div>
              <h1 className="text-3xl font-extrabold tracking-tight bg-gradient-to-r from-indigo-200 via-slate-200 to-violet-200 bg-clip-text text-transparent">
                Welcome to SyncBoard
              </h1>
              <p className="text-sm text-slate-400 mt-2 leading-relaxed">
                Draw, design, and chat with your team in real-time.
              </p>
            </div>

            {/* Auth Tab Picker */}
            <div className="flex bg-slate-950 p-1.5 rounded-2xl mb-6 border border-slate-800">
              <button
                onClick={() => { setAuthMode('guest'); setAuthError(null); }}
                className={`flex-1 py-2 rounded-xl text-xs font-semibold tracking-wide transition ${authMode === 'guest' ? 'bg-indigo-650 text-white shadow' : 'text-slate-400 hover:text-slate-200'}`}
              >
                Quick Join
              </button>
              <button
                onClick={() => { setAuthMode('login'); setAuthError(null); }}
                className={`flex-1 py-2 rounded-xl text-xs font-semibold tracking-wide transition ${authMode === 'login' ? 'bg-indigo-650 text-white shadow' : 'text-slate-400 hover:text-slate-200'}`}
              >
                Log In
              </button>
              <button
                onClick={() => { setAuthMode('signup'); setAuthError(null); }}
                className={`flex-1 py-2 rounded-xl text-xs font-semibold tracking-wide transition ${authMode === 'signup' ? 'bg-indigo-650 text-white shadow' : 'text-slate-400 hover:text-slate-200'}`}
              >
                Sign Up
              </button>
            </div>

            {/* Error message */}
            {authError && (
              <div className="flex items-center gap-2 bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 p-3.5 rounded-2xl text-xs mb-5 font-medium leading-relaxed">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{authError}</span>
              </div>
            )}

            {/* Form */}
            <form onSubmit={handleAuth} className="space-y-4">
              {authMode !== 'login' && (
                <div>
                  <label className="block text-xs font-bold text-slate-450 uppercase tracking-widest mb-1.5 px-1">
                    Display Name
                  </label>
                  <input
                    type="text"
                    required
                    value={usernameInput}
                    onChange={(e) => setUsernameInput(e.target.value)}
                    placeholder="Enter your name"
                    className="w-full bg-slate-950 border border-slate-800 rounded-2xl px-4 py-3 text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition duration-200"
                  />
                </div>
              )}

              {authMode !== 'guest' && (
                <>
                  <div>
                    <label className="block text-xs font-bold text-slate-450 uppercase tracking-widest mb-1.5 px-1">
                      Email Address
                    </label>
                    <input
                      type="email"
                      required
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full bg-slate-950 border border-slate-800 rounded-2xl px-4 py-3 text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition duration-200"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-450 uppercase tracking-widest mb-1.5 px-1">
                      Password
                    </label>
                    <input
                      type="password"
                      required
                      value={passwordInput}
                      onChange={(e) => setPasswordInput(e.target.value)}
                      placeholder="••••••••"
                      className="w-full bg-slate-950 border border-slate-800 rounded-2xl px-4 py-3 text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500 transition duration-200"
                    />
                  </div>
                </>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full bg-indigo-650 hover:bg-indigo-550 disabled:bg-indigo-700/50 text-white font-semibold py-3.5 rounded-2xl transition duration-200 flex items-center justify-center gap-2 shadow-lg shadow-indigo-650/20 cursor-pointer"
              >
                {loading ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : authMode === 'guest' ? (
                  <>
                    <span>Enter SyncBoard</span>
                    <ChevronRight className="w-4 h-4" />
                  </>
                ) : authMode === 'signup' ? (
                  <>
                    <UserPlus className="w-4 h-4" />
                    <span>Create Account</span>
                  </>
                ) : (
                  <>
                    <LogIn className="w-4 h-4" />
                    <span>Sign In</span>
                  </>
                )}
              </button>
            </form>
          </div>
        </div>
      ) : (
        /* 2. Workspace View */
        <div className="flex-1 flex flex-col min-h-screen">
          {/* Header Panel */}
          <header className="px-6 py-4 bg-slate-900 border-b border-slate-800 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 bg-gradient-to-tr from-indigo-500 to-violet-500 rounded-xl flex items-center justify-center shadow">
                <Sparkles className="w-4 h-4 text-white" />
              </div>
              <span className="font-extrabold text-lg tracking-tight bg-gradient-to-r from-indigo-200 to-violet-200 bg-clip-text text-transparent">
                SyncBoard
              </span>
              {currentRoom && (
                <div className="flex items-center gap-2 ml-4 px-3 py-1 bg-slate-850 border border-slate-750 rounded-xl">
                  <span className="text-[10px] uppercase font-bold tracking-widest text-slate-400">Room Code:</span>
                  <span className="text-xs font-mono font-extrabold text-indigo-300 select-all">{currentRoom.roomCode}</span>
                  <button 
                    onClick={copyRoomLink}
                    className="p-1 rounded hover:bg-slate-750 transition text-slate-400 hover:text-slate-100 cursor-pointer"
                    title="Copy Invite Link"
                  >
                    {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              )}
            </div>

            {/* Right: Username and Room Leaving Actions */}
            <div className="flex items-center gap-4">
              <span className="text-sm font-medium text-slate-300">
                Logged in as <span className="font-bold text-indigo-400">{session.username}</span>
              </span>
              {currentRoom ? (
                <>
                  <button
                    onClick={() => setIsChatOpen(!isChatOpen)}
                    className={`p-2 rounded-xl transition cursor-pointer flex items-center gap-1.5 text-xs font-semibold ${isChatOpen ? 'bg-slate-800 text-indigo-400 border border-slate-700' : 'bg-slate-950 hover:bg-slate-800 text-slate-400 hover:text-slate-200 border border-slate-800'}`}
                  >
                    <MessageSquare className="w-4 h-4" />
                    <span>Chat</span>
                  </button>
                  <button
                    onClick={handleLeaveRoom}
                    className="bg-slate-950 hover:bg-slate-800 border border-slate-800 px-4 py-2 rounded-xl text-xs font-semibold text-slate-300 hover:text-white transition flex items-center gap-1.5 cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Leave Board</span>
                  </button>
                </>
              ) : (
                <button
                  onClick={handleLogout}
                  className="bg-slate-950 hover:bg-red-950/30 border border-slate-850 hover:border-red-900/30 px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-red-400 transition flex items-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Log Out</span>
                </button>
              )}
            </div>
          </header>

          {/* Core Panel Content */}
          <main className="flex-1 flex overflow-hidden">
            {/* Dashboard Room Manager (Only if not in a room) */}
            {!currentRoom ? (
              <div className="flex-1 max-w-5xl mx-auto p-8 flex flex-col md:flex-row gap-8 items-stretch justify-center items-center">
                
                {/* Left card: Actions */}
                <div className="flex-1 flex flex-col gap-6">
                  <div className="bg-slate-900/50 border border-slate-800 p-6 rounded-3xl shadow-xl flex flex-col justify-between">
                    <div>
                      <h2 className="text-xl font-bold text-slate-100 flex items-center gap-2">
                        <Plus className="w-5 h-5 text-indigo-400" />
                        <span>Create a new Whiteboard</span>
                      </h2>
                      <p className="text-sm text-slate-400 mt-2 leading-relaxed">
                        Generate an instant shared canvas room. Share the 8-character room code or link with anyone to draw together.
                      </p>
                    </div>
                    <button
                      onClick={handleCreateRoom}
                      disabled={loading}
                      className="bg-indigo-650 hover:bg-indigo-550 disabled:bg-indigo-700/50 text-white font-semibold py-3 px-6 rounded-2xl shadow-lg shadow-indigo-650/15 mt-6 transition flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <span>Start New Board</span>}
                    </button>
                  </div>

                  <div className="bg-slate-900/50 border border-slate-800 p-6 rounded-3xl shadow-xl">
                    <h2 className="text-xl font-bold text-slate-100 flex items-center gap-2">
                      <ChevronRight className="w-5 h-5 text-indigo-400" />
                      <span>Join existing Board</span>
                    </h2>
                    <p className="text-sm text-slate-400 mt-2 leading-relaxed">
                      Enter the unique room code to access a board session created by a team member.
                    </p>
                    <form onSubmit={handleJoinRoom} className="flex gap-3 mt-6">
                      <input
                        type="text"
                        required
                        value={joinCodeInput}
                        onChange={(e) => setJoinCodeInput(e.target.value)}
                        placeholder="ABCD-1234"
                        className="flex-1 bg-slate-950 border border-slate-800 rounded-2xl px-4 py-3 text-sm font-mono text-indigo-300 tracking-wider placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500"
                      />
                      <button
                        type="submit"
                        disabled={loading || !joinCodeInput.trim()}
                        className="bg-indigo-650 hover:bg-indigo-550 disabled:bg-indigo-700/50 text-white font-semibold px-6 rounded-2xl transition cursor-pointer"
                      >
                        {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <span>Join</span>}
                      </button>
                    </form>
                  </div>
                </div>

                {/* Right card: Room History log */}
                <div className="flex-1 bg-slate-900/50 border border-slate-800 p-6 rounded-3xl shadow-xl flex flex-col overflow-hidden max-h-[500px]">
                  <h2 className="text-xl font-bold text-slate-100 mb-4 flex items-center gap-2">
                    <ImageIcon className="w-5 h-5 text-indigo-400" />
                    <span>Your Previous Boards</span>
                  </h2>

                  <div className="flex-1 overflow-y-auto space-y-3 pr-2 scrollbar-thin scrollbar-thumb-slate-800">
                    {roomHistory.length === 0 ? (
                      <div className="flex flex-col items-center justify-center h-full text-slate-500 py-12">
                        <ImageIcon className="w-8 h-8 mb-2 stroke-[1.5]" />
                        <p className="text-sm">No board history found.</p>
                        <p className="text-xs text-slate-600 mt-1">Boards you join will appear here.</p>
                      </div>
                    ) : (
                      roomHistory.map((entry) => (
                        <div
                          key={entry.joinedAt + entry.roomId}
                          onClick={() => joinRoomSession(entry.roomId, entry.roomCode)}
                          className="flex items-center justify-between p-4 bg-slate-950/50 hover:bg-slate-800/50 border border-slate-850 hover:border-slate-700 rounded-2xl transition cursor-pointer group"
                        >
                          <div className="flex flex-col gap-0.5">
                            <span className="font-mono font-bold text-indigo-300 group-hover:text-indigo-200 transition">
                              {entry.roomCode}
                            </span>
                            <span className="text-[10px] text-slate-400">
                              Joined: {new Date(entry.joinedAt).toLocaleDateString()} {new Date(entry.joinedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </div>
                          <ChevronRight className="w-4 h-4 text-slate-650 group-hover:text-slate-350 transition transform group-hover:translate-x-0.5" />
                        </div>
                      ))
                    )}
                  </div>
                </div>

              </div>
            ) : (
              /* Collaborative Whiteboard Canvas panel */
              <div className="flex-1 flex relative p-6 gap-6 overflow-hidden">
                <div className="flex-1 h-full overflow-hidden relative">
                  <Canvas
                    roomId={currentRoom.roomId}
                    roomCode={currentRoom.roomCode}
                    userId={session.userId}
                    username={session.username}
                    stompClient={stompClient}
                    isWsConnected={isWsConnected}
                    initialElements={initialCanvasElements}
                    onElementsChanged={handleElementsChanged}
                    onCursorMove={handleCursorMove}
                    cursors={cursors}
                    activeParticipants={activeParticipants}
                  />
                </div>

                {/* Collapsible Chat drawer */}
                {isChatOpen && (
                  <div className="w-80 h-full shrink-0 flex flex-col">
                    <Chat
                      messages={chatMessages}
                      onSendMessage={handleSendMessage}
                      currentUsername={session.username}
                    />
                  </div>
                )}
              </div>
            )}
          </main>
        </div>
      )}
    </div>
  );
}
