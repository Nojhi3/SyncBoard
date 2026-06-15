package com.syncboard.backend.websocket;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.io.Serializable;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class ClusteredMessage implements Serializable {
    private static final long serialVersionUID = 1L;
    
    private String roomCode;
    private WebSocketMessage message;
}
