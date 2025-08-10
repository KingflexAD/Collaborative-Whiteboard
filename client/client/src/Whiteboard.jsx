// src/Whiteboard.jsx
import React, { useEffect, useRef, useState } from 'react';
import { io } from 'socket.io-client';

const SERVER = import.meta.env.VITE_SERVER_URL || 'http://localhost:4000';

export default function Whiteboard({ roomId, username }) {
  const canvasRef = useRef();
  const socketRef = useRef();
  const drawingRef = useRef(false);
  const currentStrokeRef = useRef([]);
  const [color, setColor] = useState('#000000');
  const [width, setWidth] = useState(2);

  useEffect(() => {
    // connect socket
    socketRef.current = io(SERVER, { transports: ['websocket'] });
    const socket = socketRef.current;

    socket.on('connect', () => {
      socket.emit('join-room', { roomId, username });
    });

    socket.on('init', ({ strokes }) => {
      // draw existing strokes
      setTimeout(() => { // ensure canvas size set
        const ctx = canvasRef.current.getContext('2d');
        strokes.forEach(s => drawStroke(ctx, s));
      }, 50);
    });

    socket.on('stroke', ({ stroke }) => {
      const ctx = canvasRef.current.getContext('2d');
      drawStroke(ctx, stroke);
    });

    socket.on('clear', () => {
      clearCanvas();
    });

    socket.on('room-state', ({ strokes }) => {
      clearCanvas();
      const ctx = canvasRef.current.getContext('2d');
      strokes.forEach(s => drawStroke(ctx, s));
    });

    return () => socket.disconnect();
  }, [roomId, username]);

  function getPos(e){
    const rect = canvasRef.current.getBoundingClientRect();
    return {
      x: (e.clientX ?? e.touches?.[0]?.clientX) - rect.left,
      y: (e.clientY ?? e.touches?.[0]?.clientY) - rect.top
    };
  }

  function drawStroke(ctx, stroke){
    if (!stroke || !stroke.points || stroke.points.length === 0) return;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = stroke.color || '#000';
    ctx.lineWidth = stroke.width || 2;

    ctx.beginPath();
    const pts = stroke.points;
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i].x, pts[i].y);
    }
    ctx.stroke();
  }

  function clearCanvas(){
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0,0,canvas.width, canvas.height);
  }

  function handleDown(e){
    e.preventDefault();
    drawingRef.current = true;
    currentStrokeRef.current = [];
    const pos = getPos(e);
    currentStrokeRef.current.push(pos);
  }
  function handleMove(e){
    if (!drawingRef.current) {
      // send cursor position for presence
      const pos = getPos(e);
      socketRef.current.emit('cursor', { roomId, x: pos.x, y: pos.y });
      return;
    }
    const pos = getPos(e);
    currentStrokeRef.current.push(pos);
    // draw incremental
    const ctx = canvasRef.current.getContext('2d');
    drawStroke(ctx, { points: currentStrokeRef.current.slice(-2), color, width });
  }
  function handleUp(e){
    if (!drawingRef.current) return;
    drawingRef.current = false;
    const stroke = {
      points: currentStrokeRef.current,
      color,
      width,
      user: username,
      createdAt: new Date()
    };
    // draw final (already partially drawn)
    const ctx = canvasRef.current.getContext('2d');
    drawStroke(ctx, stroke);
    // send to server
    socketRef.current.emit('stroke', { roomId, stroke });
    currentStrokeRef.current = [];
  }

  function handleClear(){
    clearCanvas();
    socketRef.current.emit('clear', { roomId });
  }

  function handleUndo(){
    socketRef.current.emit('undo', { roomId, count: 1 });
  }

  return (
    <div style={{height:'100vh', display:'flex', flexDirection:'column'}}>
      <div style={{padding:8, display:'flex', gap:8, alignItems:'center'}}>
        <button onClick={handleUndo}>Undo</button>
        <button onClick={handleClear}>Clear</button>
        <label>Color<input type="color" value={color} onChange={e=>setColor(e.target.value)} /></label>
        <label>Width<input type="range" min="1" max="12" value={width} onChange={e=>setWidth(Number(e.target.value))} /></label>
        <div style={{marginLeft:'auto'}}>Room: <strong>{roomId}</strong> — User: {username}</div>
      </div>

      <div style={{flex:1, border:'1px solid #ddd', position:'relative'}}>
        <canvas
        ref={canvasRef}
        width={1920} // fixed internal resolution
        height={1080}
        style={{
            width: '100%',   // scales with container
            height: '100%',  // scales with container
            touchAction: 'none'
        }}
        onMouseDown={handleDown}
        onMouseMove={handleMove}
        onMouseUp={handleUp}
        onMouseLeave={handleUp}
        onTouchStart={handleDown}
        onTouchMove={handleMove}
        onTouchEnd={handleUp}
        />
      </div>
    </div>
  );
}
