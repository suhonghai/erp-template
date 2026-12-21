package com.suesea.erp.auth.direct;

public record DirectAuthRequest(
    String username,
    String password
) {}
