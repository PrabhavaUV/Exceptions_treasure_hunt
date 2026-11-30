import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import api from '../lib/api';
import { getSocket } from '../lib/socket';

const SocketContext = createContext(null);

export function SocketProvider({ children }) {
  const socket = getSocket();
  const activeRoomsRef = useRef(new Set());

  const [socketStatus, setSocketStatus] = useState(
    socket.connected ? 'connected' : 'disconnected'
  );
  const [connectedSockets, setConnectedSockets] = useState(0);
  const [health, setHealth] = useState({
    apiOnline: false,
    ok: false,
    dbState: 0,
    dbStatus: 'disconnected',
    eventName: 'The Golden Ticket',
    eventTagline: "This time it's not a scam, it's a surprise.",
    eventStatus: 'waiting',
    uptimeSec: 0,
    lastCheckedAt: null,
  });

  const refreshHealth = useCallback(async () => {
    try {
      const res = await api.get('/api/health');
      const data = res.data || {};
      setHealth({
        apiOnline: true,
        ok: Boolean(data.ok),
        dbState: data.dbState ?? 0,
        dbStatus: data.dbStatus || 'disconnected',
        eventName: data.eventName || 'The Golden Ticket',
        eventTagline: data.eventTagline || "This time it's not a scam, it's a surprise.",
        eventStatus: data.eventStatus || 'waiting',
        uptimeSec: data.uptimeSec ?? 0,
        lastCheckedAt: new Date().toISOString(),
      });
      if (typeof data.connectedSockets === 'number') {
        setConnectedSockets(data.connectedSockets);
      }
    } catch {
      setHealth((prev) => ({
        ...prev,
        apiOnline: false,
        ok: false,
        dbState: 0,
        dbStatus: 'disconnected',
        lastCheckedAt: new Date().toISOString(),
      }));
    }
  }, [socket.connected]);

  useEffect(() => {
    refreshHealth();
    const timer = setInterval(refreshHealth, 10000);
    return () => clearInterval(timer);
  }, [refreshHealth]);

  useEffect(() => {
    function handleConnect() {
      setSocketStatus('connected');
      for (const room of activeRoomsRef.current) {
        socket.emit('room:join', { room });
      }
      refreshHealth();
    }

    function handleDisconnect() {
      setSocketStatus('disconnected');
    }

    function handleReconnectAttempt() {
      setSocketStatus('reconnecting');
    }

    function handleConnectError() {
      setSocketStatus((prev) => (prev === 'connected' ? 'reconnecting' : 'reconnecting'));
    }

    function handleSystemConnected(payload) {
      if (typeof payload?.connectedSockets === 'number') {
        setConnectedSockets(payload.connectedSockets);
      }
    }

    function handleClientsCount(payload) {
      if (typeof payload?.connectedSockets === 'number') {
        setConnectedSockets(payload.connectedSockets);
      }
    }

    function handleGameStatusChanged(payload) {
      if (payload?.eventStatus) {
        setHealth((prev) => ({
          ...prev,
          eventStatus: payload.eventStatus,
          eventName: payload.eventName || prev.eventName,
          eventTagline: payload.eventTagline ?? prev.eventTagline,
        }));
      }
    }

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.io.on('reconnect_attempt', handleReconnectAttempt);
    socket.on('connect_error', handleConnectError);
    socket.on('system:connected', handleSystemConnected);
    socket.on('system:clientsCount', handleClientsCount);
    socket.on('game:statusChanged', handleGameStatusChanged);

    if (!socket.connected) {
      socket.connect();
    } else {
      handleConnect();
    }

    return () => {
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.io.off('reconnect_attempt', handleReconnectAttempt);
      socket.off('connect_error', handleConnectError);
      socket.off('system:connected', handleSystemConnected);
      socket.off('system:clientsCount', handleClientsCount);
      socket.off('game:statusChanged', handleGameStatusChanged);
    };
  }, [socket, refreshHealth]);

  const joinRoom = useCallback(
    (room) => {
      activeRoomsRef.current.add(room);
      if (!socket.connected) {
        socket.connect();
      } else {
        socket.emit('room:join', { room });
      }
    },
    [socket]
  );

  const value = {
    socket,
    socketStatus,
    connectedSockets,
    health,
    refreshHealth,
    joinRoom,
  };

  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
}

export function useSocket() {
  const ctx = useContext(SocketContext);
  if (!ctx) {
    throw new Error('useSocket must be used inside SocketProvider');
  }
  return ctx;
}
