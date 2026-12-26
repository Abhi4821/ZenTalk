package com.audio_service.redis;

import lombok.RequiredArgsConstructor;
import org.redisson.api.RLock;
import org.redisson.api.RedissonClient;
import org.springframework.stereotype.Service;
import java.util.concurrent.TimeUnit;
import java.util.function.Supplier;

@Service
@RequiredArgsConstructor
public class DistributedLockService {
    private final RedissonClient redissonClient;
    public <T> T execute(
            String key,
            long waitSeconds,
            long leaseSeconds,
            Supplier<T> supplier){
        RLock lock =
                redissonClient.getLock(key);
        boolean acquired=false;
        try{
            acquired=
                    lock.tryLock(
                            waitSeconds,
                            leaseSeconds,
                            TimeUnit.SECONDS
                    );
            if(!acquired){
                throw new RuntimeException(
                        "Unable to acquire Redis lock : "+key
                );
            }
            return supplier.get();
        }
        catch (InterruptedException e){
            Thread.currentThread().interrupt();
            throw new RuntimeException(e);
        }
        finally {
            if(acquired && lock.isHeldByCurrentThread()){
                lock.unlock();
            }
        }
    }
    public void execute(
            String key,
            Runnable runnable){
        execute(
                key,
                5,
                30,
                ()->{
                    runnable.run();
                    return null;
                });
    }

    /** Runs the action only when no other server instance is running it. */
    public void executeIfFree(String key, Runnable runnable) {
        RLock lock = redissonClient.getLock(key);
        boolean acquired = false;
        try {
            acquired = lock.tryLock(0, 60, TimeUnit.SECONDS);
            if (acquired) runnable.run();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        } finally {
            if (acquired && lock.isHeldByCurrentThread()) lock.unlock();
        }
    }

    /** Locks both users in a fixed order, so two calls can never block each other. */
    public <T> T executeForUsers(String userA, String userB, Supplier<T> supplier) {
        String first = userA.compareTo(userB) <= 0 ? userA : userB;
        String second = first.equals(userA) ? userB : userA;
        return execute("audio:user:" + first, 5, 30,
                () -> execute("audio:user:" + second, 5, 30, supplier));
    }
}
