package com.zentalk.video.redis;

import org.springframework.core.task.SimpleAsyncTaskExecutor;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;
import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.redis.connection.RedisConnectionFactory;
import org.springframework.data.redis.listener.ChannelTopic;
import org.springframework.data.redis.listener.RedisMessageListenerContainer;
import org.springframework.data.redis.listener.adapter.MessageListenerAdapter;

@Configuration
@RequiredArgsConstructor
public class RedisPubSubConfig {

    public static final String VIDEO_QUEUE_TOPIC =
            "video.queue.events";

    public static final String VIDEO_CALL_TOPIC =
            "video.call.events";

    @Bean
    public ChannelTopic queueTopic() {
        return new ChannelTopic(VIDEO_QUEUE_TOPIC);

    }

    @Bean
    public ChannelTopic callTopic() {

        return new ChannelTopic(VIDEO_CALL_TOPIC);

    }

    @Bean
    public MessageListenerAdapter listenerAdapter(
            RedisMessageSubscriber subscriber) {

        return new MessageListenerAdapter(
                subscriber,
                "receiveMessage"
        );

    }

    @Bean
    public RedisMessageListenerContainer redisContainer(

            RedisConnectionFactory connectionFactory,

            MessageListenerAdapter adapter,

            ChannelTopic queueTopic,

            ChannelTopic callTopic) {

        RedisMessageListenerContainer container =
                new RedisMessageListenerContainer();

        container.setConnectionFactory(connectionFactory);
        // One thread keeps signaling messages in the order they were sent.
        ThreadPoolTaskExecutor executor = new ThreadPoolTaskExecutor();
        executor.setCorePoolSize(1);
        executor.setMaxPoolSize(1);
        executor.setThreadNamePrefix("video-events-");
        executor.initialize();
        container.setTaskExecutor(executor);
        container.setSubscriptionExecutor(new SimpleAsyncTaskExecutor("video-redis-"));

        container.addMessageListener(adapter, queueTopic);

        container.addMessageListener(adapter, callTopic);

        return container;

    }

}