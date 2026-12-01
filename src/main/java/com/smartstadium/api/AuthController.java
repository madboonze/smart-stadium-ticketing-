package com.smartstadium.api;

import com.smartstadium.api.dto.AccountResponse;
import com.smartstadium.api.dto.AuthResponse;
import com.smartstadium.api.dto.LoginRequest;
import com.smartstadium.api.dto.RegisterRequest;
import com.smartstadium.domain.user.Account;
import com.smartstadium.service.AccountService;
import com.smartstadium.service.CurrentAccountResolver;
import com.smartstadium.service.PasswordResetService;
import com.smartstadium.service.TokenService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.Map;

@RestController
@RequestMapping("/api/auth")
public class AuthController {
    private final AccountService accountService;
    private final TokenService tokenService;
    private final CurrentAccountResolver resolver;
    private final PasswordResetService passwordReset;

    public AuthController(AccountService accountService, TokenService tokenService,
                          CurrentAccountResolver resolver, PasswordResetService passwordReset) {
        this.accountService = accountService;
        this.tokenService = tokenService;
        this.resolver = resolver;
        this.passwordReset = passwordReset;
    }

    @PostMapping("/register")
    @ResponseStatus(HttpStatus.CREATED)
    public AuthResponse register(@Valid @RequestBody RegisterRequest request) {
        if (!request.passwordsMatch()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "The two passwords do not match.");
        }
        try {
            Account account = accountService.registerCustomer(
                    request.fullName(), request.username(), request.email(),
                    request.phoneNumber(), request.password());
            return response(account);
        } catch (IllegalArgumentException ex) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, ex.getMessage());
        }
    }

    @PostMapping("/login")
    public AuthResponse login(@Valid @RequestBody LoginRequest request) {
        Account account = accountService.authenticate(request.email(), request.password())
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.UNAUTHORIZED, "Invalid email or password."));
        return response(account);
    }

    @PostMapping("/logout")
    public Map<String, String> logout(@RequestHeader(value = "Authorization", required = false)
                                      String authorization) {
        if (authorization != null && authorization.startsWith("Bearer ")) {
            tokenService.revoke(authorization.substring(7).trim());
        }
        return Map.of("message", "Logged out.");
    }

    @GetMapping("/me")
    public AccountResponse me(@RequestHeader(value = "Authorization", required = false)
                              String authorization) {
        return AccountResponse.from(require(authorization));
    }

    /** Updates the display name and phone number. The email address is fixed. */
    @PutMapping("/me")
    public AccountResponse updateProfile(@RequestHeader(value = "Authorization", required = false)
                                         String authorization,
                                         @RequestBody Map<String, String> body) {
        Account account = require(authorization);
        try {
            return AccountResponse.from(accountService.updateProfile(
                    account.getId(), body.get("fullName"), body.get("phoneNumber")));
        } catch (IllegalArgumentException ex) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, ex.getMessage());
        }
    }

    /** Changes a password when the current one is known. */
    @PostMapping("/change-password")
    public Map<String, String> changePassword(
            @RequestHeader(value = "Authorization", required = false) String authorization,
            @RequestBody Map<String, String> body) {
        Account account = require(authorization);
        try {
            accountService.changePassword(account.getId(),
                    body.get("currentPassword"), body.get("newPassword"));
            return Map.of("message", "Password changed.");
        } catch (IllegalArgumentException ex) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, ex.getMessage());
        }
    }

    /**
     * Starts the forgot-password flow.
     *
     * <p>The answer is the same whether or not the address is registered, so this page
     * cannot be used to discover which email addresses have accounts. The real code is
     * written to the server log, since the project has no mail server.</p>
     */
    @PostMapping("/forgot-password")
    public Map<String, String> forgotPassword(@RequestBody Map<String, String> body) {
        passwordReset.requestReset(body.get("email"));
        return Map.of("message",
                "If that email address has an account, a reset code has been issued. "
                        + "This project has no mail server, so the code is printed in the "
                        + "server console window.");
    }

    /** Finishes the forgot-password flow with the code from the server log. */
    @PostMapping("/reset-password")
    public Map<String, String> resetPassword(@RequestBody Map<String, String> body) {
        try {
            passwordReset.resetPassword(body.get("token"), body.get("newPassword"));
            return Map.of("message", "Password updated. You can sign in with it now.");
        } catch (IllegalArgumentException ex) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, ex.getMessage());
        }
    }

    private Account require(String authorization) {
        return resolver.resolve(authorization)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.UNAUTHORIZED, "Authentication required."));
    }

    private AuthResponse response(Account account) {
        return new AuthResponse(tokenService.issue(account), account.getId(),
                account.getFullName(), account.getEmail(), account.getRole());
    }
}
