package com.syncboard.backend.service;

import com.syncboard.backend.dto.RoomHistoryDto;
import com.syncboard.backend.model.Board;
import com.syncboard.backend.model.Room;
import com.syncboard.backend.model.RoomHistory;
import com.syncboard.backend.model.User;
import com.syncboard.backend.repository.BoardRepository;
import com.syncboard.backend.repository.RoomHistoryRepository;
import com.syncboard.backend.repository.RoomRepository;
import com.syncboard.backend.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.Random;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class RoomService {

    private final RoomRepository roomRepository;
    private final BoardRepository boardRepository;
    private final RoomHistoryRepository roomHistoryRepository;
    private final UserRepository userRepository;
    private final Random random = new Random();

    @Transactional
    public Room createRoom(UUID creatorId) {
        User creator = userRepository.findById(creatorId)
                .orElseThrow(() -> new RuntimeException("User not found"));

        String roomCode = generateUniqueRoomCode();

        Room room = Room.builder()
                .roomCode(roomCode)
                .createdBy(creator)
                .build();
        Room savedRoom = roomRepository.save(room);

        // Auto-create a blank board for this room
        Board board = Board.builder()
                .room(savedRoom)
                .boardData("[]") // Empty array representation for canvas elements
                .build();
        boardRepository.save(board);

        // Add creator's join event to Room History
        RoomHistory history = RoomHistory.builder()
                .user(creator)
                .room(savedRoom)
                .build();
        roomHistoryRepository.save(history);

        return savedRoom;
    }

    @Transactional
    public Room joinRoom(String roomCode, UUID userId) {
        Room room = roomRepository.findByRoomCode(roomCode)
                .orElseThrow(() -> new RuntimeException("Room not found with code: " + roomCode));

        User user = userRepository.findById(userId)
                .orElseThrow(() -> new RuntimeException("User not found"));

        // Check if there is already an active session for this user in this room.
        // If not, record a new join session.
        Optional<RoomHistory> activeSession = roomHistoryRepository
                .findFirstByUserIdAndRoomIdAndLeftAtIsNullOrderByJoinedAtDesc(userId, room.getId());

        if (activeSession.isEmpty()) {
            RoomHistory history = RoomHistory.builder()
                    .user(user)
                    .room(room)
                    .build();
            roomHistoryRepository.save(history);
        }

        return room;
    }

    @Transactional
    public void leaveRoom(UUID roomId, UUID userId) {
        // Find user's active session in the room
        Optional<RoomHistory> activeSession = roomHistoryRepository
                .findFirstByUserIdAndRoomIdAndLeftAtIsNullOrderByJoinedAtDesc(userId, roomId);

        if (activeSession.isPresent()) {
            RoomHistory history = activeSession.get();
            history.setLeftAt(LocalDateTime.now());
            roomHistoryRepository.save(history);
        }
    }

    @Transactional(readOnly = true)
    public List<RoomHistoryDto> getUserRoomHistory(UUID userId) {
        List<RoomHistory> historyList = roomHistoryRepository.findByUserIdOrderByJoinedAtDesc(userId);
        return historyList.stream()
                .map(h -> RoomHistoryDto.builder()
                        .roomId(h.getRoom().getId())
                        .roomCode(h.getRoom().getRoomCode())
                        .joinedAt(h.getJoinedAt())
                        .leftAt(h.getLeftAt())
                        .build())
                .collect(Collectors.toList());
    }

    private String generateUniqueRoomCode() {
        String characters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
        StringBuilder code;
        do {
            code = new StringBuilder();
            for (int i = 0; i < 8; i++) {
                if (i == 4) code.append("-");
                code.append(characters.charAt(random.nextInt(characters.length())));
            }
        } while (roomRepository.existsByRoomCode(code.toString()));
        return code.toString();
    }
}
