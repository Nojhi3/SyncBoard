package com.syncboard.backend.service;

import com.syncboard.backend.dto.ChatMessageDto;
import com.syncboard.backend.model.ChatMessage;
import com.syncboard.backend.model.Room;
import com.syncboard.backend.model.User;
import com.syncboard.backend.repository.ChatMessageRepository;
import com.syncboard.backend.repository.RoomRepository;
import com.syncboard.backend.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class ChatService {

    private final ChatMessageRepository chatMessageRepository;
    private final RoomRepository roomRepository;
    private final UserRepository userRepository;

    @Transactional
    public ChatMessage saveMessage(UUID roomId, UUID userId, String username, String messageContent) {
        Room room = roomRepository.findById(roomId)
                .orElseThrow(() -> new RuntimeException("Room not found: " + roomId));
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new RuntimeException("User not found: " + userId));

        ChatMessage message = ChatMessage.builder()
                .room(room)
                .user(user)
                .username(username)
                .message(messageContent)
                .build();

        return chatMessageRepository.save(message);
    }

    @Transactional(readOnly = true)
    public List<ChatMessageDto> getChatHistory(UUID roomId) {
        List<ChatMessage> messages = chatMessageRepository.findByRoomIdOrderBySentAtAsc(roomId);
        return messages.stream()
                .map(m -> ChatMessageDto.builder()
                        .id(m.getId())
                        .username(m.getUsername())
                        .message(m.getMessage())
                        .sentAt(m.getSentAt())
                        .build())
                .collect(Collectors.toList());
    }
}
