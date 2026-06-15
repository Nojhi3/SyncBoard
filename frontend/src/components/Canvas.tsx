import React, { useEffect, useRef, useState, useCallback } from 'react';
import type { Client } from '@stomp/stompjs';
import type { CanvasElement, Point, ToolType, CursorPosition } from '../types';
import { 
  Square, Circle, Minus, Type, Pencil, Eraser, 
  Undo2, Redo2, Trash2, Download, Users 
} from 'lucide-react';

interface CanvasProps {
  roomId: string;
  roomCode: string;
  userId: string;
  username: string;
  stompClient: Client | null;
  isWsConnected: boolean;
  onElementsChanged: (elements: CanvasElement[]) => void;
  initialElements: CanvasElement[];
  onCursorMove: (x: number, y: number) => void;
  cursors: Record<string, CursorPosition>;
  activeParticipants: string[];
}

export const Canvas: React.FC<CanvasProps> = ({
  roomId,
  roomCode,
  userId,
  username,
  stompClient,
  isWsConnected,
  onElementsChanged,
  initialElements,
  onCursorMove,
  cursors,
  activeParticipants
}) => {
  const staticCanvasRef = useRef<HTMLCanvasElement>(null);
  const interactiveCanvasRef = useRef<HTMLCanvasElement>(null);
  const lastCursorEmit = useRef<number>(0);

  // Resolve unused roomId warning
  useEffect(() => {
    console.log("Room ID loaded:", roomId);
  }, [roomId]);

  const [elements, setElements] = useState<CanvasElement[]>(initialElements);
  const [undoStack, setUndoStack] = useState<CanvasElement[][]>([]);
  const [redoStack, setRedoStack] = useState<CanvasElement[][]>([]);

  const [tool, setTool] = useState<ToolType>('freehand');
  const [color, setColor] = useState('#3b82f6');
  const [width, setWidth] = useState(4);
  const [fontSize] = useState(20);
  const [isDrawing, setIsDrawing] = useState(false);
  const [currentPoints, setCurrentPoints] = useState<Point[]>([]);

  // Text tool overlay state
  const [textInput, setTextInput] = useState<{ x: number; y: number; val: string } | null>(null);

  // Synchronize initial elements on reload
  useEffect(() => {
    setElements(initialElements);
  }, [initialElements]);

  // Redraw the static canvas whenever the elements change
  const drawStaticElements = useCallback(() => {
    const canvas = staticCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const w = canvas.width / dpr;
    const h = canvas.height / dpr;

    // Clear static canvas
    ctx.clearRect(0, 0, w, h);

    elements.forEach(element => {
      ctx.lineWidth = element.width;
      ctx.strokeStyle = element.color;
      ctx.fillStyle = element.color;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      const points = element.points;
      if (points.length === 0) return;

      if (element.type === 'freehand' || element.type === 'eraser') {
        if (element.type === 'eraser') {
          ctx.globalCompositeOperation = 'destination-out';
        } else {
          ctx.globalCompositeOperation = 'source-over';
        }
        ctx.beginPath();
        ctx.moveTo(points[0].x * w, points[0].y * h);
        for (let i = 1; i < points.length; i++) {
          ctx.lineTo(points[i].x * w, points[i].y * h);
        }
        ctx.stroke();
        ctx.globalCompositeOperation = 'source-over'; // Reset
      } else if (element.type === 'line') {
        if (points.length < 2) return;
        ctx.beginPath();
        ctx.moveTo(points[0].x * w, points[0].y * h);
        ctx.lineTo(points[1].x * w, points[1].y * h);
        ctx.stroke();
      } else if (element.type === 'rectangle') {
        if (points.length < 2) return;
        const x1 = points[0].x * w;
        const y1 = points[0].y * h;
        const x2 = points[1].x * w;
        const y2 = points[1].y * h;
        ctx.strokeRect(x1, y1, x2 - x1, y2 - y1);
      } else if (element.type === 'circle') {
        if (points.length < 2) return;
        const x1 = points[0].x * w;
        const y1 = points[0].y * h;
        const x2 = points[1].x * w;
        const y2 = points[1].y * h;
        const r = Math.sqrt(Math.pow(x2 - x1, 2) + Math.pow(y2 - y1, 2));
        ctx.beginPath();
        ctx.arc(x1, y1, r, 0, 2 * Math.PI);
        ctx.stroke();
      } else if (element.type === 'text') {
        ctx.font = `${element.fontSize || 20}px sans-serif`;
        ctx.fillText(element.text || '', points[0].x * w, points[0].y * h);
      }
    });
  }, [elements]);

  useEffect(() => {
    drawStaticElements();
  }, [elements, drawStaticElements]);

  // Handle canvas sizing and high DPI retina scaling
  const resizeCanvas = useCallback(() => {
    const canvas = interactiveCanvasRef.current;
    const staticCanvas = staticCanvasRef.current;
    if (!canvas || !staticCanvas) return;

    const parent = canvas.parentElement;
    if (!parent) return;

    const width = parent.clientWidth;
    const height = parent.clientHeight;
    const dpr = window.devicePixelRatio || 1;

    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    staticCanvas.style.width = `${width}px`;
    staticCanvas.style.height = `${height}px`;

    canvas.width = width * dpr;
    canvas.height = height * dpr;
    staticCanvas.width = width * dpr;
    staticCanvas.height = height * dpr;

    const ctx = canvas.getContext('2d');
    const staticCtx = staticCanvas.getContext('2d');
    if (ctx && staticCtx) {
      ctx.scale(dpr, dpr);
      staticCtx.scale(dpr, dpr);
    }

    drawStaticElements();
  }, [drawStaticElements]);

  useEffect(() => {
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);
    return () => window.removeEventListener('resize', resizeCanvas);
  }, [resizeCanvas]);

  // Draw active shape preview on the interactive canvas
  const drawActivePreview = (points: Point[]) => {
    const canvas = interactiveCanvasRef.current;
    if (!canvas || points.length === 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width / (window.devicePixelRatio || 1), canvas.height / (window.devicePixelRatio || 1));

    ctx.lineWidth = width;
    ctx.strokeStyle = tool === 'eraser' ? '#d1d5db' : color;
    ctx.fillStyle = color;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (tool === 'freehand' || tool === 'eraser') {
      ctx.beginPath();
      ctx.moveTo(points[0].x, points[0].y);
      for (let i = 1; i < points.length; i++) {
        ctx.lineTo(points[i].x, points[i].y);
      }
      ctx.stroke();
    } else if (tool === 'line') {
      if (points.length < 2) return;
      ctx.beginPath();
      ctx.moveTo(points[0].x, points[0].y);
      ctx.lineTo(points[1].x, points[1].y);
      ctx.stroke();
    } else if (tool === 'rectangle') {
      if (points.length < 2) return;
      const x = points[0].x;
      const y = points[0].y;
      const w = points[1].x - x;
      const h = points[1].y - y;
      ctx.strokeRect(x, y, w, h);
    } else if (tool === 'circle') {
      if (points.length < 2) return;
      const r = Math.sqrt(Math.pow(points[1].x - points[0].x, 2) + Math.pow(points[1].y - points[0].y, 2));
      ctx.beginPath();
      ctx.arc(points[0].x, points[0].y, r, 0, 2 * Math.PI);
      ctx.stroke();
    }
  };

  // Coordinates extraction utility
  const getCoordinates = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>): Point => {
    const canvas = interactiveCanvasRef.current;
    if (!canvas) return { x: 0, y: 0 };

    const rect = canvas.getBoundingClientRect();
    let clientX = 0;
    let clientY = 0;

    if ('touches' in e) {
      if (e.touches.length === 0) return { x: 0, y: 0 };
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    } else {
      clientX = e.clientX;
      clientY = e.clientY;
    }

    return {
      x: clientX - rect.left,
      y: clientY - rect.top
    };
  };

  // WebSocket action emitter
  const emitWebSocketAction = (type: string, payload: any) => {
    if (stompClient && stompClient.connected) {
      stompClient.publish({
        destination: `/app/room/${roomCode}`,
        body: JSON.stringify({
          type,
          userId,
          username,
          payload
        })
      });
    }
  };

  // Drawing Actions
  const handleStart = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (textInput) return; // Ignore if adding text
    const point = getCoordinates(e);

    if (tool === 'text') {
      setTextInput({ x: point.x, y: point.y, val: '' });
      return;
    }

    setIsDrawing(true);
    setCurrentPoints([point]);

    const canvas = interactiveCanvasRef.current;
    const dpr = window.devicePixelRatio || 1;
    const w = canvas ? canvas.width / dpr : 1;
    const h = canvas ? canvas.height / dpr : 1;
    const relPoint = { x: point.x / w, y: point.y / h };
    
    // Broadcast Draw Start (normalized)
    emitWebSocketAction('DRAW_START', {
      tool,
      color,
      width,
      points: [relPoint]
    });
  };

  const handleMove = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const point = getCoordinates(e);
    
    const canvas = interactiveCanvasRef.current;
    const dpr = window.devicePixelRatio || 1;
    const w = canvas ? canvas.width / dpr : 1;
    const h = canvas ? canvas.height / dpr : 1;

    // Throttle cursor update broadcasts (send relative coordinates)
    const now = Date.now();
    if (now - lastCursorEmit.current > 80) {
      onCursorMove(point.x / w, point.y / h);
      lastCursorEmit.current = now;
    }

    if (!isDrawing) return;

    let updatedPoints = [...currentPoints];
    if (tool === 'freehand' || tool === 'eraser') {
      updatedPoints.push(point);
    } else {
      updatedPoints = [currentPoints[0], point];
    }

    setCurrentPoints(updatedPoints);
    drawActivePreview(updatedPoints);

    const relPoints = updatedPoints.map(p => ({
      x: p.x / w,
      y: p.y / h
    }));

    // Broadcast Draw Progress (normalized)
    emitWebSocketAction('DRAW_PROGRESS', {
      tool,
      color,
      width,
      points: relPoints
    });
  };

  const handleEnd = () => {
    if (!isDrawing) return;
    setIsDrawing(false);

    const canvas = interactiveCanvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width / (window.devicePixelRatio || 1), canvas.height / (window.devicePixelRatio || 1));
    }

    const dpr = window.devicePixelRatio || 1;
    const w = canvas ? canvas.width / dpr : 1;
    const h = canvas ? canvas.height / dpr : 1;

    // Convert local absolute points to relative points
    const relativePoints = currentPoints.map(p => ({
      x: p.x / w,
      y: p.y / h
    }));

    // Save history state
    setUndoStack([...undoStack, elements]);
    setRedoStack([]); // Clear redo stack on new action

    const newElement: CanvasElement = {
      id: `elem-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      type: tool === 'eraser' ? 'eraser' : tool as any,
      points: relativePoints,
      color: tool === 'eraser' ? 'transparent' : color,
      width
    };

    const updatedElements = [...elements, newElement];
    setElements(updatedElements);
    onElementsChanged(updatedElements);

    // Broadcast Draw End (Commit element)
    emitWebSocketAction('DRAW_END', {
      elementId: newElement.id,
      tool: newElement.type,
      strokeColor: newElement.color,
      strokeWidth: newElement.width,
      points: newElement.points
    });

    setCurrentPoints([]);
  };

  // Text Element Commit
  const commitTextElement = () => {
    if (!textInput || !textInput.val.trim()) {
      setTextInput(null);
      return;
    }

    const canvas = interactiveCanvasRef.current;
    const dpr = window.devicePixelRatio || 1;
    const w = canvas ? canvas.width / dpr : 1;
    const h = canvas ? canvas.height / dpr : 1;

    setUndoStack([...undoStack, elements]);
    setRedoStack([]);

    const newElement: CanvasElement = {
      id: `elem-${Date.now()}`,
      type: 'text',
      points: [{ x: textInput.x / w, y: textInput.y / h }],
      color,
      width: 1,
      text: textInput.val,
      fontSize
    };

    const updatedElements = [...elements, newElement];
    setElements(updatedElements);
    onElementsChanged(updatedElements);

    // Broadcast Text Commit
    emitWebSocketAction('DRAW_END', {
      elementId: newElement.id,
      tool: 'text',
      strokeColor: newElement.color,
      strokeWidth: 1,
      points: newElement.points,
      text: newElement.text,
      fontSize: newElement.fontSize
    });

    setTextInput(null);
  };

  // Canvas History Operations
  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1];
    const newUndo = undoStack.slice(0, -1);
    
    setRedoStack([...redoStack, elements]);
    setUndoStack(newUndo);
    setElements(previous);
    onElementsChanged(previous);

    emitWebSocketAction('UNDO', { elements: previous });
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    const newRedo = redoStack.slice(0, -1);

    setUndoStack([...undoStack, elements]);
    setRedoStack(newRedo);
    setElements(next);
    onElementsChanged(next);

    emitWebSocketAction('REDO', { elements: next });
  };

  const handleClear = () => {
    setUndoStack([...undoStack, elements]);
    setRedoStack([]);
    setElements([]);
    onElementsChanged([]);

    emitWebSocketAction('CLEAR', {});
  };

  // Canvas Export to PNG
  const exportPNG = () => {
    const staticCanvas = staticCanvasRef.current;
    if (!staticCanvas) return;
    
    // Create download link
    const link = document.createElement('a');
    link.download = `syncboard-${roomCode}.png`;
    link.href = staticCanvas.toDataURL();
    link.click();
  };

  // Listen to incoming WebSocket events mapped to elements state
  useEffect(() => {
    if (!stompClient) return;

    const onMessageReceived = (messageBody: any) => {
      const data = JSON.parse(messageBody.body);
      if (data.userId === userId) return; // Ignore our own messages

      switch (data.type) {
        case 'DRAW_START':
        case 'DRAW_PROGRESS':
          // Render other user's active progress on the interactive canvas
          drawActivePreviewForPeer(data);
          break;

        case 'DRAW_END':
          // Peer committed a shape: clear interactive canvas and commit to elements list
          clearInteractiveCanvas();
          commitPeerElement(data);
          break;

        case 'UNDO':
        case 'REDO':
          if (data.payload && data.payload.elements) {
            setElements(data.payload.elements);
          }
          break;

        case 'CLEAR':
          setElements([]);
          break;
      }
    };

    // Helper functions for peer rendering
    const drawActivePreviewForPeer = (data: any) => {
      const canvas = interactiveCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const p = data.payload;
      if (!p.points || p.points.length === 0) return;

      const dpr = window.devicePixelRatio || 1;
      const w = canvas.width / dpr;
      const h = canvas.height / dpr;

      ctx.clearRect(0, 0, w, h);
      ctx.lineWidth = p.width;
      ctx.strokeStyle = p.tool === 'eraser' ? '#d1d5db' : p.color;
      ctx.fillStyle = p.color;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Map relative peer points back to local absolute coordinates
      const mappedPoints = p.points.map((pt: Point) => ({
        x: pt.x * w,
        y: pt.y * h
      }));

      if (p.tool === 'freehand' || p.tool === 'eraser') {
        ctx.beginPath();
        ctx.moveTo(mappedPoints[0].x, mappedPoints[0].y);
        for (let i = 1; i < mappedPoints.length; i++) {
          ctx.lineTo(mappedPoints[i].x, mappedPoints[i].y);
        }
        ctx.stroke();
      } else if (p.tool === 'line') {
        if (mappedPoints.length < 2) return;
        ctx.beginPath();
        ctx.moveTo(mappedPoints[0].x, mappedPoints[0].y);
        ctx.lineTo(mappedPoints[1].x, mappedPoints[1].y);
        ctx.stroke();
      } else if (p.tool === 'rectangle') {
        if (mappedPoints.length < 2) return;
        ctx.strokeRect(mappedPoints[0].x, mappedPoints[0].y, mappedPoints[1].x - mappedPoints[0].x, mappedPoints[1].y - mappedPoints[0].y);
      } else if (p.tool === 'circle') {
        if (mappedPoints.length < 2) return;
        const r = Math.sqrt(Math.pow(mappedPoints[1].x - mappedPoints[0].x, 2) + Math.pow(mappedPoints[1].y - mappedPoints[0].y, 2));
        ctx.beginPath();
        ctx.arc(mappedPoints[0].x, mappedPoints[0].y, r, 0, 2 * Math.PI);
        ctx.stroke();
      }
    };

    const clearInteractiveCanvas = () => {
      const canvas = interactiveCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width / (window.devicePixelRatio || 1), canvas.height / (window.devicePixelRatio || 1));
    };

    const commitPeerElement = (data: any) => {
      const p = data.payload;
      const newElem: CanvasElement = {
        id: p.elementId,
        type: p.tool,
        points: p.points,
        color: p.strokeColor,
        width: p.strokeWidth,
        text: p.text,
        fontSize: p.fontSize
      };
      setElements(prev => {
        // Prevent duplicate commits
        if (prev.some(el => el.id === newElem.id)) return prev;
        return [...prev, newElem];
      });
    };

    if (!stompClient || !isWsConnected) return;

    const subscription = stompClient.subscribe(`/topic/room/${roomCode}`, onMessageReceived);
    return () => {
      subscription.unsubscribe();
    };
  }, [stompClient, isWsConnected, userId, roomCode]);

  return (
    <div className="flex flex-col h-full bg-white rounded-2xl border border-slate-250 overflow-hidden shadow-lg select-none">
      {/* Top toolbar */}
      <div className="flex flex-wrap items-center justify-between px-6 py-3 bg-slate-50 border-b border-slate-200 gap-4">
        {/* Left Side: Drawing Tools */}
        <div className="flex items-center gap-1.5 bg-slate-200/60 p-1 rounded-xl">
          <button
            onClick={() => setTool('freehand')}
            className={`p-2 rounded-lg transition cursor-pointer ${tool === 'freehand' ? 'bg-indigo-600 text-white shadow' : 'text-slate-650 hover:bg-slate-300/50 hover:text-slate-800'}`}
            title="Pencil"
          >
            <Pencil className="w-4 h-4" />
          </button>
          <button
            onClick={() => setTool('line')}
            className={`p-2 rounded-lg transition cursor-pointer ${tool === 'line' ? 'bg-indigo-600 text-white shadow' : 'text-slate-650 hover:bg-slate-300/50 hover:text-slate-800'}`}
            title="Line"
          >
            <Minus className="w-4 h-4" />
          </button>
          <button
            onClick={() => setTool('rectangle')}
            className={`p-2 rounded-lg transition cursor-pointer ${tool === 'rectangle' ? 'bg-indigo-600 text-white shadow' : 'text-slate-650 hover:bg-slate-300/50 hover:text-slate-800'}`}
            title="Rectangle"
          >
            <Square className="w-4 h-4" />
          </button>
          <button
            onClick={() => setTool('circle')}
            className={`p-2 rounded-lg transition cursor-pointer ${tool === 'circle' ? 'bg-indigo-600 text-white shadow' : 'text-slate-650 hover:bg-slate-300/50 hover:text-slate-800'}`}
            title="Circle"
          >
            <Circle className="w-4 h-4" />
          </button>
          <button
            onClick={() => setTool('text')}
            className={`p-2 rounded-lg transition cursor-pointer ${tool === 'text' ? 'bg-indigo-600 text-white shadow' : 'text-slate-650 hover:bg-slate-300/50 hover:text-slate-800'}`}
            title="Text"
          >
            <Type className="w-4 h-4" />
          </button>
          <div className="w-[1px] h-6 bg-slate-300 mx-1" />
          <button
            onClick={() => setTool('eraser')}
            className={`p-2 rounded-lg transition cursor-pointer ${tool === 'eraser' ? 'bg-indigo-600 text-white shadow' : 'text-slate-650 hover:bg-slate-300/50 hover:text-slate-800'}`}
            title="Eraser"
          >
            <Eraser className="w-4 h-4" />
          </button>
        </div>

        {/* Center: Attributes */}
        <div className="flex items-center gap-4">
          {/* Colors */}
          {tool !== 'eraser' && (
            <div className="flex items-center gap-1.5 bg-slate-200/60 p-1 rounded-xl">
              {['#3b82f6', '#ef4444', '#10b981', '#f59e0b', '#8b5cf6', '#1f2937'].map((c) => (
                <button
                  key={c}
                  onClick={() => setColor(c)}
                  className={`w-6 h-6 rounded-lg transition border-2 cursor-pointer ${color === c ? 'scale-110 border-slate-700' : 'border-transparent hover:scale-105'}`}
                  style={{ backgroundColor: c }}
                />
              ))}
              <input 
                type="color" 
                value={color} 
                onChange={(e) => setColor(e.target.value)} 
                className="w-6 h-6 rounded-lg border-0 cursor-pointer overflow-hidden opacity-0 absolute"
                id="color-picker"
              />
              <label 
                htmlFor="color-picker" 
                className="w-6 h-6 rounded-lg border-2 border-slate-300 bg-slate-100 hover:border-slate-500 cursor-pointer flex items-center justify-center text-[10px] text-slate-700"
                title="Custom color"
              >
                +
              </label>
            </div>
          )}

          {/* Width */}
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Size</span>
            <input
              type="range"
              min="1"
              max="20"
              value={width}
              onChange={(e) => setWidth(parseInt(e.target.value))}
              className="w-24 accent-indigo-600 h-1 bg-slate-200 rounded-lg appearance-none cursor-pointer"
            />
            <span className="text-xs font-mono font-bold text-slate-700 w-5">{width}px</span>
          </div>
        </div>

        {/* Right Side: Actions */}
        <div className="flex items-center gap-1.5 bg-slate-200/60 p-1 rounded-xl">
          <button
            onClick={handleUndo}
            disabled={undoStack.length === 0}
            className="p-2 rounded-lg text-slate-650 hover:bg-slate-300/50 hover:text-slate-800 disabled:opacity-40 disabled:hover:bg-transparent transition cursor-pointer"
            title="Undo"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            onClick={handleRedo}
            disabled={redoStack.length === 0}
            className="p-2 rounded-lg text-slate-650 hover:bg-slate-300/50 hover:text-slate-800 disabled:opacity-40 disabled:hover:bg-transparent transition cursor-pointer"
            title="Redo"
          >
            <Redo2 className="w-4 h-4" />
          </button>
          <button
            onClick={handleClear}
            disabled={elements.length === 0}
            className="p-2 rounded-lg text-red-500 hover:bg-red-50 hover:text-red-650 disabled:opacity-40 disabled:hover:bg-transparent transition cursor-pointer"
            title="Clear Board"
          >
            <Trash2 className="w-4 h-4" />
          </button>
          <div className="w-[1px] h-6 bg-slate-300 mx-1" />
          <button
            onClick={exportPNG}
            className="p-2 rounded-lg text-indigo-650 hover:bg-indigo-50 hover:text-indigo-700 transition cursor-pointer flex items-center gap-1 text-xs font-medium"
            title="Export PNG"
          >
            <Download className="w-4 h-4" />
            <span>Export</span>
          </button>
        </div>
      </div>

      {/* Main Drawing Area */}
      <div className="flex-1 relative bg-slate-50/50 canvas-grid overflow-hidden">
        {/* Static drawing board */}
        <canvas
          ref={staticCanvasRef}
          className="absolute inset-0 w-full h-full pointer-events-none"
        />

        {/* Interactive hover layer */}
        <canvas
          ref={interactiveCanvasRef}
          onMouseDown={handleStart}
          onMouseMove={handleMove}
          onMouseUp={handleEnd}
          onMouseLeave={handleEnd}
          onTouchStart={handleStart}
          onTouchMove={handleMove}
          onTouchEnd={handleEnd}
          className="absolute inset-0 w-full h-full cursor-crosshair touch-none"
        />

        {/* Text Tool Overlay Input */}
        {textInput && (
          <input
            type="text"
            autoFocus
            value={textInput.val}
            onChange={(e) => setTextInput({ ...textInput, val: e.target.value })}
            onBlur={commitTextElement}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitTextElement();
              if (e.key === 'Escape') setTextInput(null);
            }}
            className="absolute bg-white border-2 border-indigo-500 outline-none px-2 py-1 font-sans font-medium rounded-lg shadow-xl text-slate-800 z-50 min-w-[150px]"
            style={{
              left: textInput.x,
              top: textInput.y - 18,
              fontSize: `16px`,
              lineHeight: '1.2',
            }}
          />
        )}

        {/* User Cursors layer */}
        {Object.values(cursors).map((cursor) => {
          if (cursor.userId === userId) return null;
          const canvas = interactiveCanvasRef.current;
          const dpr = window.devicePixelRatio || 1;
          const w = canvas ? canvas.width / dpr : 0;
          const h = canvas ? canvas.height / dpr : 0;
          return (
            <div
              key={cursor.userId}
              className="absolute pointer-events-none transition-all duration-75 ease-out select-none"
              style={{ left: cursor.x * w, top: cursor.y * h }}
            >
              {/* Pointer Icon */}
              <div 
                className="w-3.5 h-3.5 rounded-full border-2 border-white shadow-md bg-emerald-500"
              />
              {/* Username label */}
              <div className="absolute left-4 top-0 bg-slate-900/90 text-white text-[10px] font-semibold px-2 py-0.5 rounded shadow-lg border border-slate-700 whitespace-nowrap">
                {cursor.username}
              </div>
            </div>
          );
        })}

        {/* Active Participants List overlay */}
        <div className="absolute top-4 right-4 flex items-center gap-2 bg-slate-900/90 text-slate-100 text-xs px-3 py-1.5 rounded-xl border border-slate-750 shadow-2xl backdrop-blur-sm pointer-events-none select-none">
          <Users className="w-3.5 h-3.5 text-indigo-400" />
          <span className="font-semibold">{activeParticipants.length} Online</span>
        </div>
      </div>
    </div>
  );
};
