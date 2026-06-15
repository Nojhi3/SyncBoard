# SyncBoard: Real-Time Collaborative Whiteboard - Implementation Plan

SyncBoard is a real-time collaborative whiteboard application allowing multiple users to draw together on a shared canvas. This document outlines the system architecture, database design, API specifications, WebSocket communication protocols, and the step-by-step execution plan.

---

## 1. System Architecture

To show how the system scales, we introduce a **Mini Load Balancer** and cluster backend nodes using **Hazelcast** (an embedded in-memory data grid, serving as a free, library-based alternative to Redis).

```mermaid
graph TD
    Client1[React Client A] <-->|HTTP/WS| LB[Mini Load Balancer Port 8080]
    Client2[React Client B] <-->|HTTP/WS| LB
    LB -->|Round Robin HTTP & WS| Backend1[Spring Boot App Instance 1 - Port 8081]
    LB -->|Round Robin HTTP & WS| Backend2[Spring Boot App Instance 2 - Port 8082]
    Backend1 <-->|Hazelcast Cluster Sync| Backend2
    Backend1 <--> PostgreSQL[(PostgreSQL Database)]
    Backend2 <--> PostgreSQL
```

### Tech Stack
- **Mini Load Balancer**: A simple Spring Boot Gateway or custom proxy server routing traffic round-robin.
- **Frontend**: React (Vite), TypeScript, Tailwind CSS, HTML5 Canvas API, Lucide React (for icons), HTML2Canvas / jsPDF (for exports).
- **Backend**: Java, Spring Boot, Spring Security (JWT), Spring Data JPA, Spring WebSocket, Hazelcast (for clustered WebSocket session/topic broadcast).
- **Database**: PostgreSQL (persisting users, rooms, board states, chat history, and room join history).

---

## 2. Database Design & Entity Schemas

We will use PostgreSQL as our database.

```mermaid
erDiagram
    USERS {
        UUID id PK
        VARCHAR username
        VARCHAR email UNIQUE
        VARCHAR password
        TIMESTAMP created_at
    }
    ROOMS {
        UUID id PK
        VARCHAR room_code UNIQUE
        UUID created_by FK
        TIMESTAMP created_at
    }
    BOARDS {
        UUID id PK
        UUID room_id FK
        TEXT board_data
        TIMESTAMP updated_at
    }
    ROOM_HISTORY {
        UUID id PK
        UUID user_id FK
        UUID room_id FK
        TIMESTAMP joined_at
        TIMESTAMP left_at
    }
    CHAT_MESSAGES {
        UUID id PK
        UUID room_id FK
        UUID user_id FK
        VARCHAR username
        TEXT message
        TIMESTAMP sent_at
    }
    USERS ||--o{ ROOMS : "creates"
    ROOMS ||--|| BOARDS : "has"
    USERS ||--o{ ROOM_HISTORY : "tracks"
    ROOMS ||--o{ ROOM_HISTORY : "tracks"
    ROOMS ||--o{ CHAT_MESSAGES : "contains"
    USERS ||--o{ CHAT_MESSAGES : "sends"
```

### Entity Fields Detailed

#### A. User Entity (`users`)
- `id`: UUID (Primary Key)
- `username`: VARCHAR(50), NOT NULL
- `email`: VARCHAR(100), UNIQUE, NULLABLE (allows guest users without emails)
- `password`: VARCHAR(255), NULLABLE (null for guests)
- `created_at`: TIMESTAMP

#### B. Room Entity (`rooms`)
- `id`: UUID (Primary Key)
- `room_code`: VARCHAR(10), UNIQUE, NOT NULL
- `created_by`: UUID, FOREIGN KEY referencing `users(id)`, NULLABLE
- `created_at`: TIMESTAMP

#### C. Board Entity (`boards`)
- `id`: UUID (Primary Key)
- `room_id`: UUID, UNIQUE, FOREIGN KEY referencing `rooms(id)`
- `board_data`: TEXT (or JSONB) — Stores serialized canvas elements
- `updated_at`: TIMESTAMP

#### D. Room History Entity (`room_history`)
Tracks the history of rooms a user has joined.
- `id`: UUID (Primary Key)
- `user_id`: UUID, FOREIGN KEY referencing `users(id)`, NOT NULL
- `room_id`: UUID, FOREIGN KEY referencing `rooms(id)`, NOT NULL
- `joined_at`: TIMESTAMP, NOT NULL
- `left_at`: TIMESTAMP, NULLABLE (updated when leaving)

#### E. Chat Message Entity (`chat_messages`)
- `id`: UUID (Primary Key)
- `room_id`: UUID, FOREIGN KEY referencing `rooms(id)`, NOT NULL
- `user_id`: UUID, FOREIGN KEY referencing `users(id)`, NOT NULL
- `username`: VARCHAR(50), NOT NULL (redundant but helps with fast rendering)
- `message`: TEXT, NOT NULL
- `sent_at`: TIMESTAMP, NOT NULL

---

## 3. API & Communication Protocols

### A. Authentication & Room Management (REST APIs)

| Endpoint | Method | Auth Required | Description | Request Body | Response Body |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `/api/auth/signup` | POST | No | Register new email/password user | `{username, email, password}` | `{message, userId}` |
| `/api/auth/login` | POST | No | Authenticate user & return JWT | `{email, password}` | `{token, username, userId}` |
| `/api/auth/guest` | POST | No | Creates a temporary guest user | `{username}` | `{token, username, userId, isGuest: true}` |
| `/api/rooms` | POST | Yes | **Create Room**: Create room & board, add to user history | `{}` | `{roomCode, roomId}` |
| `/api/rooms/join` | POST | Yes | **Join Room**: Join room by room code, add to history | `{roomCode}` | `{roomCode, roomId}` |
| `/api/rooms/leave` | POST | Yes | **Leave Room**: Mark room history session as left | `{roomId}` | `{success: true}` |
| `/api/rooms` | GET | Yes | **Room History**: Fetch history of rooms joined by the user | None | `Array<{roomId, roomCode, joinedAt, leftAt}>` |
| `/api/rooms/{roomId}/chat`| GET | Yes | **Chat History**: Fetch messages sent in the room | None | `Array<{id, username, message, sentAt}>` |
| `/api/boards/{roomId}` | GET | Yes | Load saved board history / elements | None | `{roomId, boardData, updatedAt}` |

### B. Real-Time Collaboration & Chat (WebSockets)
We will use Spring STOMP WebSockets over SockJS (fallback) or raw WebSockets.
Hazelcast will sync the message broker topics across all running backend instances.

- **Connection Endpoint**: `/ws-syncboard` (protected by JWT in handshake)
- **Subscription Topic**: `/topic/room/{roomCode}`
- **Destination Prefix**: `/app/room/{roomCode}`

#### WebSocket Message Types

```typescript
type MessageType = 
  | 'JOIN'         // User joined the room
  | 'LEAVE'        // User left the room
  | 'CURSOR'       // User's mouse/pointer position
  | 'DRAW_START'   // Mouse/touch down
  | 'DRAW_PROGRESS'// Mouse/touch move
  | 'DRAW_END'     // Mouse/touch up
  | 'TEXT_ADD'     // Text element added or modified
  | 'UNDO'         // Undo last action
  | 'REDO'         // Redo undone action
  | 'CLEAR'        // Clear whiteboard canvas
  | 'CHAT_MSG'     // Live text chat message
```

#### Message Payloads Structure
```json
// Example: CHAT_MSG payload
{
  "type": "CHAT_MSG",
  "userId": "d3b07384-d113-4a12-8700-d8ef492d5252",
  "username": "Alex",
  "payload": {
    "message": "Let's draw a circle here!",
    "timestamp": "2026-06-14T23:28:00Z"
  }
}
```

---

## 4. Frontend Architecture & Canvas Engine

The React Canvas engine will manage drawing using a declarative path model. 

### Canvas State & Optimization
1. **Double Buffering (Multi-Canvas approach)**:
   - **Static Canvas**: Renders all completed elements.
   - **Interactive Canvas**: Renders only the active drawing element under development (e.g. current brush path).
2. **Local Canvas History**:
   - `historyStack` (Undo Stack) & `redoStack`.
3. **Workspace Chat Window**:
   - Overlay drawer on the right/bottom containing live chat list and input box, hidden or shown dynamically.

---

## 5. Implementation Roadmap

### Phase 1: Database Setup & Local Dev Environment
- [ ] Initialize PostgreSQL local database.
- [ ] Configure Spring Boot project with Maven dependencies (Web, Security, JPA, PostgreSQL, Websocket, Hazelcast).
- [ ] Initialize React Vite app with TypeScript and Tailwind CSS.
- [ ] Setup Git workspace.

### Phase 2: Backend Authentication, Rooms & Chat APIs
- [ ] Build User entities, repositories, and authentication controllers.
- [ ] Implement JWT filters, password encoders, and token generation.
- [ ] Implement Guest session token generator.
- [ ] Build Room, Board, RoomHistory, and ChatMessage entities and repositories.
- [ ] Implement the unified `/api/rooms` controller:
  - `POST /api/rooms` (Create)
  - `POST /api/rooms/join` (Join)
  - `POST /api/rooms/leave` (Leave)
  - `GET /api/rooms` (History)
- [ ] Write API to fetch chat history (`GET /api/rooms/{roomId}/chat`).

### Phase 3: Mini Load Balancer Setup
- [ ] Set up a mini Spring Boot application acting as a reverse proxy using `spring-cloud-gateway` or simple routing filters.
- [ ] Configure Gateway to route requests to ports `8081` and `8082`.
- [ ] Set up configurations to run the main backend on ports `8081` and `8082`.
- [ ] Integrate **Hazelcast** clustering configuration in the backend so sessions/WebSocket messages replicate between instances.

### Phase 4: Frontend Layout, Canvas Engine & Chat UI
- [ ] Build responsive Landing/Auth page (Sign Up, Log In, Guest Login, Room Code input, Room history viewer).
- [ ] Create Whiteboard Dashboard layout with canvas toolbar.
- [ ] Setup HTML Canvas element with proper high-DPI scaling.
- [ ] Build Canvas drawing logic (Freehand, Line, Rectangle, Circle, Eraser).
- [ ] Implement Text tool with direct canvas text editing.
- [ ] Add side/overlay Chat panel UI for typing and reading text messages.

### Phase 5: WebSocket Integration & Collaboration
- [ ] Configure WebSocket messaging broker with Hazelcast cluster support in Spring Boot.
- [ ] Set up SockJS/STOMP connection in React.
- [ ] Sync real-time drawing actions.
- [ ] Sync real-time cursor coordinates with names.
- [ ] Connect WebSocket chat updates (`CHAT_MSG` message type). Broadcast is saved to the database on receipt.
- [ ] Handle room participant updates.
- [ ] Sync history actions (Undo, Redo, Clear) across peers.

### Phase 6: Board State Persistence & Export
- [ ] Periodically save board state to PostgreSQL after inactivity.
- [ ] Fetch board state and chat history on room join.
- [ ] Add PNG and PDF export.
- [ ] Add auto-reconnection toasts.

### Phase 7: Styling & Verification
- [ ] Verify latency meets requirements (ensure optimized drawing loop).
- [ ] Style application with glassmorphic dark UI panels over light canvas.
- [ ] Verify Load Balancer functions by running instance 8081 and 8082, connecting clients to port 8080, and checking clustered drawing synchronization.

---

## 6. Verification & Test Plan

1. **Load Balancer & Clustered Websocket Tests**:
   - Spin up LB on 8080, Backend 1 on 8081, Backend 2 on 8082.
   - Verify connection routing (round-robin).
   - Draw on client connected to Backend 1; verify client connected to Backend 2 receives it immediately via Hazelcast WebSocket sync.
2. **Unified Room API & History Tests**:
   - Create a room, join another room, leave.
   - Verify room history lists both rooms with correct joined/left timestamps.
3. **Chat Persistence & Live Update Tests**:
   - Send chat messages; verify they appear instantly in other clients.
   - Refresh the page and verify that previous chats and drawing states are loaded.
