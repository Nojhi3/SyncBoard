package com.syncboard.backend.websocket;

import com.hazelcast.core.HazelcastInstance;
import com.hazelcast.topic.ITopic;
import com.syncboard.backend.service.ChatService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.handler.annotation.DestinationVariable;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.stereotype.Controller;

import java.util.UUID;

@Controller
@RequiredArgsConstructor
@Slf4j
public class WebSocketController {

    private final HazelcastInstance hazelcastInstance;
    private final ChatService chatService;

    @MessageMapping("/room/{roomCode}")
    public void handleRoomMessage(@DestinationVariable String roomCode, WebSocketMessage message) {
        log.info("Received message of type {} for room {} from user {}", 
                 message.getType(), roomCode, message.getUsername());

        // If it's a chat message, persist it in the database
        if ("CHAT_MSG".equalsIgnoreCase(message.getType())) {
            try {
                String chatMsg = (String) message.getPayload().get("message");
                String roomIdStr = (String) message.getPayload().get("roomId");
                UUID roomId = UUID.fromString(roomIdStr);
                UUID userId = UUID.fromString(message.getUserId());
                chatService.saveMessage(roomId, userId, message.getUsername(), chatMsg);
            } catch (Exception e) {
                log.error("Failed to save chat message to PostgreSQL", e);
            }
        }

        // Publish to Hazelcast topic for cluster-wide synchronization
        ITopic<ClusteredMessage> topic = hazelcastInstance.getTopic("syncboard-websocket-topic");
        topic.publish(new ClusteredMessage(roomCode, message));
    }
}
