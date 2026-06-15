const API_BASE_URL = 'http://localhost:8080/api';

const getHeaders = (): HeadersInit => {
  const token = localStorage.getItem('syncboard_token');
  return {
    'Content-Type': 'application/json',
    ...(token ? { 'Authorization': `Bearer ${token}` } : {})
  };
};

async function handleResponse(response: Response) {
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || 'Something went wrong');
  }
  return data;
}

export const api = {
  // Authentication
  async signup(username: string, email: string, password?: string) {
    const res = await fetch(`${API_BASE_URL}/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, email, password })
    });
    return handleResponse(res);
  },

  async login(email: string, password?: string) {
    const res = await fetch(`${API_BASE_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    const data = await handleResponse(res);
    localStorage.setItem('syncboard_token', data.token);
    return data;
  },

  async guestLogin(username: string) {
    const res = await fetch(`${API_BASE_URL}/auth/guest`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username })
    });
    const data = await handleResponse(res);
    localStorage.setItem('syncboard_token', data.token);
    return data;
  },

  // Rooms
  async createRoom() {
    const res = await fetch(`${API_BASE_URL}/rooms`, {
      method: 'POST',
      headers: getHeaders()
    });
    return handleResponse(res);
  },

  async joinRoom(roomCode: string) {
    const res = await fetch(`${API_BASE_URL}/rooms/join`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ roomCode })
    });
    return handleResponse(res);
  },

  async leaveRoom(roomId: string) {
    const res = await fetch(`${API_BASE_URL}/rooms/leave?roomId=${roomId}`, {
      method: 'POST',
      headers: getHeaders()
    });
    return handleResponse(res);
  },

  async getRoomHistory() {
    const res = await fetch(`${API_BASE_URL}/rooms`, {
      method: 'GET',
      headers: getHeaders()
    });
    return handleResponse(res);
  },

  // Chat History
  async getChatHistory(roomId: string) {
    const res = await fetch(`${API_BASE_URL}/rooms/${roomId}/chat`, {
      method: 'GET',
      headers: getHeaders()
    });
    return handleResponse(res);
  },

  // Board Data
  async getBoardData(roomId: string) {
    const res = await fetch(`${API_BASE_URL}/boards/${roomId}`, {
      method: 'GET',
      headers: getHeaders()
    });
    return handleResponse(res);
  },

  async saveBoardData(roomId: string, boardData: string) {
    const res = await fetch(`${API_BASE_URL}/boards/${roomId}`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ boardData })
    });
    return handleResponse(res);
  }
};
