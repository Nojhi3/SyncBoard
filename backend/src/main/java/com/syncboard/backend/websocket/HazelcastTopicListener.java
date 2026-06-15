package com.syncboard.backend.websocket;

import com.hazelcast.core.HazelcastInstance;
import com.hazelcast.topic.ITopic;
import com.hazelcast.topic.Message;
import com.hazelcast.topic.MessageListener;
import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
@Slf4j
public class HazelcastTopicListener implements MessageListener<ClusteredMessage> {

    private final HazelcastInstance hazelcastInstance;
    private final SimpMessagingTemplate messagingTemplate;

    @PostConstruct
    public void init() {
        ITopic<ClusteredMessage> topic = hazelcastInstance.getTopic("syncboard-websocket-topic");
        topic.addMessageListener(this);
        log.info("Successfully registered Hazelcast topic listener for syncboard-websocket-topic");
    }

    @Override
    public void onMessage(Message<ClusteredMessage> messageEvent) {
        ClusteredMessage clusteredMessage = messageEvent.getMessageObject();
        if (clusteredMessage != null) {
            String destination = "/topic/room/" + clusteredMessage.getRoomCode();
            log.debug("Hazelcast message received. Syncing to local WS: {}", destination);
            messagingTemplate.convertAndSend(destination, clusteredMessage.getMessage());
        }
    }
}
