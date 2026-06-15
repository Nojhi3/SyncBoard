package com.syncboard.backend.config;

import com.hazelcast.config.*;
import com.hazelcast.core.Hazelcast;
import com.hazelcast.core.HazelcastInstance;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class HazelcastConfig {

    @Bean
    public HazelcastInstance hazelcastInstance() {
        Config config = new Config();
        config.setClusterName("syncboard-cluster");

        // Network configuration for local development
        NetworkConfig network = config.getNetworkConfig();
        JoinConfig join = network.getJoin();
        join.getMulticastConfig().setEnabled(false); // Disable multicast to avoid network conflicts
        join.getTcpIpConfig()
            .setEnabled(true)
            .addMember("127.0.0.1"); // Auto-discover instances running locally on different ports

        return Hazelcast.newHazelcastInstance(config);
    }
}
