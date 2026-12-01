package com.smartstadium.persistence.repository;

import com.smartstadium.persistence.entity.UserEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

/**
 * Accounts in the database.
 *
 * <p>Email and username are stored already lower-cased by the service, so these lookups
 * compare exactly rather than ignoring case.</p>
 */
public interface UserRepository extends JpaRepository<UserEntity, String> {

    Optional<UserEntity> findByEmail(String email);

    Optional<UserEntity> findByUsername(String username);

    boolean existsByEmail(String email);

    boolean existsByUsername(String username);

    List<UserEntity> findByRole(String role);
}
