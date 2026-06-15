export interface Point {
  x: number;
  y: number;
}

export interface CanvasElement {
  id: string;
  type: 'freehand' | 'line' | 'rectangle' | 'circle' | 'text' | 'eraser';
  points: Point[];
  color: string;
  width: number;
  text?: string;
  fontSize?: number;
}

export interface UserSession {
  token: string;
  username: string;
  userId: string;
  isGuest: boolean;
}

export interface RoomHistoryEntry {
  roomId: string;
  roomCode: string;
  joinedAt: string;
  leftAt: string | null;
}

export interface ChatMessage {
  id: string;
  username: string;
  message: string;
  sentAt: string;
}

export type ToolType = 'freehand' | 'line' | 'rectangle' | 'circle' | 'text' | 'eraser';

export interface CursorPosition {
  userId: string;
  username: string;
  x: number;
  y: number;
}
