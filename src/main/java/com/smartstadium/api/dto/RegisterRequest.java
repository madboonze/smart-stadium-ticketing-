package com.smartstadium.api.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/**
 * Registration form.
 *
 * <p>{@code username} and {@code phoneNumber} are optional so the older two-field
 * registration calls and the existing tests keep working; when they are left out the
 * service derives a username from the email address.</p>
 *
 * <p>{@code confirmPassword} is checked by {@link #passwordsMatch()} rather than by an
 * annotation, because a cross-field rule needs to compare two values.</p>
 */
public record RegisterRequest(
        @NotBlank @Size(max = 80) String fullName,

        // No minimum here: an empty box means "derive it from the email", and the
        // service enforces the 3-character minimum once it knows the real value.
        @Size(max = 30)
        @Pattern(regexp = "^[a-zA-Z0-9._-]*$",
                message = "Username may only contain letters, digits, dots, underscores and hyphens.")
        String username,

        @NotBlank @Email @Size(max = 160) String email,

        @Pattern(regexp = "^$|^\\+?[0-9 ()-]{7,20}$",
                message = "Enter a valid phone number.")
        String phoneNumber,

        @NotBlank @Size(min = 8, max = 72) String password,

        String confirmPassword
) {
    /**
     * True when the confirmation box was left out entirely, or when it matches. A blank
     * confirmation is treated as "not supplied" so existing API callers are unaffected.
     */
    public boolean passwordsMatch() {
        return confirmPassword == null || confirmPassword.isBlank()
                || confirmPassword.equals(password);
    }
}
