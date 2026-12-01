package com.smartstadium.api.dto;

import com.smartstadium.domain.user.Account;
import com.smartstadium.domain.user.UserRole;

/** The account as the browser sees it. The password hash is deliberately absent. */
public record AccountResponse(String id, String fullName, String username, String email,
                              String phoneNumber, UserRole role, String createdAt) {

    public static AccountResponse from(Account account) {
        return new AccountResponse(
                account.getId(),
                account.getFullName(),
                account.getUsername(),
                account.getEmail(),
                account.getPhoneNumber(),
                account.getRole(),
                account.getCreatedAt() == null ? null : account.getCreatedAt().toString());
    }
}
