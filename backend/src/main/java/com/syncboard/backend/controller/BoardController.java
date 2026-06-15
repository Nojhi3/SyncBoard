package com.syncboard.backend.controller;

import com.syncboard.backend.model.Board;
import com.syncboard.backend.service.BoardService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/boards")
@RequiredArgsConstructor
@CrossOrigin(origins = "http://localhost:5173", allowCredentials = "true")
public class BoardController {

    private final BoardService boardService;

    @GetMapping("/{roomId}")
    public ResponseEntity<?> getBoard(@PathVariable UUID roomId) {
        try {
            Board board = boardService.getBoardByRoomId(roomId);
            Map<String, Object> response = new HashMap<>();
            response.put("roomId", board.getRoom().getId().toString());
            response.put("boardData", board.getBoardData());
            response.put("updatedAt", board.getUpdatedAt());
            return ResponseEntity.ok(response);
        } catch (Exception e) {
            Map<String, String> error = new HashMap<>();
            error.put("error", e.getMessage());
            return ResponseEntity.badRequest().body(error);
        }
    }

    @PostMapping("/{roomId}")
    public ResponseEntity<?> saveBoard(
            @PathVariable UUID roomId,
            @RequestBody Map<String, String> body) {
        try {
            String boardData = body.get("boardData");
            if (boardData == null) {
                return ResponseEntity.badRequest().body("boardData cannot be null");
            }
            Board board = boardService.saveBoardData(roomId, boardData);
            Map<String, Object> response = new HashMap<>();
            response.put("roomId", board.getRoom().getId().toString());
            response.put("boardData", board.getBoardData());
            response.put("updatedAt", board.getUpdatedAt());
            return ResponseEntity.ok(response);
        } catch (Exception e) {
            Map<String, String> error = new HashMap<>();
            error.put("error", e.getMessage());
            return ResponseEntity.badRequest().body(error);
        }
    }
}
