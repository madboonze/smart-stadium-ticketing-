
package com.smartstadium.api;

import com.smartstadium.service.CurrentAccountResolver;
import com.smartstadium.service.MatchManagementService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;

@ExtendWith(MockitoExtension.class)
class MatchControllerSecurityTest {

    private static final String AUTH_HEADER = "Bearer invalid-token";

    @Mock
    private MatchManagementService matchManagementService;

    @Mock
    private CurrentAccountResolver currentAccountResolver;

    @InjectMocks
    private MatchController matchController;

    @Test
    void createMatchRejectsUnauthorizedUser() {
        assertUnauthorized(() -> matchController.create(null, AUTH_HEADER));
    }

    @Test
    void putMatchOnSaleRejectsUnauthorizedUser() {
        assertUnauthorized(() ->
                matchController.putOnSale("match-1", AUTH_HEADER));
    }

    @Test
    void markSoldOutRejectsUnauthorizedUser() {
        assertUnauthorized(() ->
                matchController.markSoldOut("match-1", AUTH_HEADER));
    }

    @Test
    void completeMatchRejectsUnauthorizedUser() {
        assertUnauthorized(() ->
                matchController.markCompleted("match-1", AUTH_HEADER));
    }

    @Test
    void cancelMatchRejectsUnauthorizedUser() {
        assertUnauthorized(() ->
                matchController.cancel("match-1", AUTH_HEADER));
    }

    private void assertUnauthorized(org.junit.jupiter.api.function.Executable operation) {
        doThrow(new SecurityException("Authentication required."))
                .when(currentAccountResolver)
                .requireAdmin(AUTH_HEADER);

        assertThrows(SecurityException.class, operation);

        verify(currentAccountResolver, times(1))
                .requireAdmin(AUTH_HEADER);

        verifyNoInteractions(matchManagementService);
    }
}
