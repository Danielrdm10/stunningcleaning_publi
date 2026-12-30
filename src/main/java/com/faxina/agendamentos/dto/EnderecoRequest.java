package com.faxina.agendamentos.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record EnderecoRequest(
        @NotBlank String street1,
        String street2,
        @NotBlank String city,
        @NotBlank @Size(max = 40) String state,
        @NotBlank @Size(max = 20) String zipCode,
        @Size(max = 80) String country
) {
}
