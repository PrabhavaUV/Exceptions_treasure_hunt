import { Server } from 'socket.io';

const VALID_ROOMS = new Set(['admin', 'leaderboard', 'players']);

let ioInstance = null;

/**
 * Returns total connected Socket.IO clients across the server.
 */
export function getConnectedSocketsCount() {
  if (!ioInstance) return 0;
  return ioInstance.sockets.sockets.size;
}

/**
 * Returns the initialized Socket.IO Server instance.
 */
export function getIO() {
  return ioInstance;
}

/**
 * Attaches Socket.IO to the shared Node HTTP server and configures rooms and telemetry.
 */
export function initSocket(httpServer, allowedOrigins) {
  ioInstance = new Server(httpServer, {
    cors: {
      origin: allowedOrigins,
      credentials: true,
    },
    transports: ['websocket', 'polling'],
  });

  ioInstance.on('connection', (socket) => {
    const connectedSockets = getConnectedSocketsCount();

    socket.emit('system:connected', {
      socketId: socket.id,
      serverTime: new Date().toISOString(),
      connectedSockets,
    });

    ioInstance.to('admin').emit('system:clientsCount', { connectedSockets });

    socket.on('room:join', (payload = {}) => {
      const room = typeof payload === 'string' ? payload : payload.room;
      if (!VALID_ROOMS.has(room)) {
        return;
      }

      socket.join(room);

      if (room === 'admin') {
        socket.emit('system:clientsCount', {
          connectedSockets: getConnectedSocketsCount(),
        });
      }
    });

    socket.on('disconnect', () => {
      const remaining = getConnectedSocketsCount();
      ioInstance.to('admin').emit('system:clientsCount', {
        connectedSockets: remaining,
      });
    });
  });

  return ioInstance;
}
