package com.syncboard.backend.websocket;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.io.Serializable;
import java.util.Map;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class WebSocketMessage implements Serializable {
    private static final long serialVersionUID = 1L;

    private String type; // JOIN, LEAVE, CURSOR, DRAW_START, DRAW_PROGRESS, DRAW_END, TEXT_ADD, UNDO, REDO, CLEAR, CHAT_MSG
    private String userId;
    private String username;
    private Map<String, Object> payload;
}
