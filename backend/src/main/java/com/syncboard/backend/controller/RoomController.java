package com.syncboard.backend.controller;

import com.syncboard.backend.dto.ChatMessageDto;
import com.syncboard.backend.dto.JoinRoomRequest;
import com.syncboard.backend.dto.RoomHistoryDto;
import com.syncboard.backend.model.Room;
import com.syncboard.backend.security.CustomUserDetails;
import com.syncboard.backend.service.ChatService;
import com.syncboard.backend.service.RoomService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/rooms")
@RequiredArgsConstructor
@CrossOrigin(origins = "http://localhost:5173", allowCredentials = "true")
public class RoomController {

    private final RoomService roomService;
    private final ChatService chatService;

    @PostMapping
    public ResponseEntity<?> createRoom(@AuthenticationPrincipal CustomUserDetails userDetails) {
        try {
            Room room = roomService.createRoom(userDetails.getId());
            Map<String, String> response = new HashMap<>();
            response.put("roomId", room.getId().toString());
            response.put("roomCode", room.getRoomCode());
            return ResponseEntity.ok(response);
        } catch (Exception e) {
            Map<String, String> error = new HashMap<>();
            error.put("error", e.getMessage());
            return ResponseEntity.badRequest().body(error);
        }
    }

    @PostMapping("/join")
    public ResponseEntity<?> joinRoom(
            @RequestBody JoinRoomRequest request,
            @AuthenticationPrincipal CustomUserDetails userDetails) {
        try {
            Room room = roomService.joinRoom(request.getRoomCode(), userDetails.getId());
            Map<String, String> response = new HashMap<>();
            response.put("roomId", room.getId().toString());
            response.put("roomCode", room.getRoomCode());
            return ResponseEntity.ok(response);
        } catch (Exception e) {
            Map<String, String> error = new HashMap<>();
            error.put("error", e.getMessage());
            return ResponseEntity.badRequest().body(error);
        }
    }

    @PostMapping("/leave")
    public ResponseEntity<?> leaveRoom(
            @RequestParam UUID roomId,
            @AuthenticationPrincipal CustomUserDetails userDetails) {
        try {
            roomService.leaveRoom(roomId, userDetails.getId());
            Map<String, Boolean> response = new HashMap<>();
            response.put("success", true);
            return ResponseEntity.ok(response);
        } catch (Exception e) {
            Map<String, String> error = new HashMap<>();
            error.put("error", e.getMessage());
            return ResponseEntity.badRequest().body(error);
        }
    }

    @GetMapping
    public ResponseEntity<?> getRoomHistory(@AuthenticationPrincipal CustomUserDetails userDetails) {
        try {
            List<RoomHistoryDto> history = roomService.getUserRoomHistory(userDetails.getId());
            return ResponseEntity.ok(history);
        } catch (Exception e) {
            Map<String, String> error = new HashMap<>();
            error.put("error", e.getMessage());
            return ResponseEntity.badRequest().body(error);
        }
    }

    @GetMapping("/{roomId}/chat")
    public ResponseEntity<?> getChatHistory(@PathVariable UUID roomId) {
        try {
            List<ChatMessageDto> chatHistory = chatService.getChatHistory(roomId);
            return ResponseEntity.ok(chatHistory);
        } catch (Exception e) {
            Map<String, String> error = new HashMap<>();
            error.put("error", e.getMessage());
            return ResponseEntity.badRequest().body(error);
        }
    }
}
