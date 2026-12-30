package com.faxina.agendamentos.dto;

import jakarta.validation.constraints.Size;
import java.util.stream.Stream;

/** Address where every field may be left out, used by records that do not depend on a location. */
public record EnderecoOpcionalRequest(
        String street1,
        String street2,
        String city,
        @Size(max = 40) String state,
        @Size(max = 20) String zipCode,
        @Size(max = 80) String country
) {
    public boolean vazio() {
        return Stream.of(street1, street2, city, state, zipCode, country)
                .allMatch(valor -> valor == null || valor.isBlank());
    }
}
