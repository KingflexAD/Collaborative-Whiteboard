// src/App.jsx
import React, { useState } from 'react';
import Whiteboard from './Whiteboard';

export default function App() {
  const [joined, setJoined] = useState(false);
  const [roomId, setRoomId] = useState('');
  const [username, setUsername] = useState('');

  function join() {
    if (!roomId) return alert('enter room id');
    setJoined(true);
  }

  if (!joined) {
    return (
      <div style={{padding:20}}>
        <h2>Collaborative Whiteboard — Join / Create</h2>
        <input placeholder="room id" value={roomId} onChange={e=>setRoomId(e.target.value)} />
        <input placeholder="username" value={username} onChange={e=>setUsername(e.target.value)} />
        <button onClick={join}>Join</button>
        <p>Tip: use any short room id (like "team-1")</p>
      </div>
    );
  }

  return <Whiteboard roomId={roomId} username={username || 'anon'} />;
}
