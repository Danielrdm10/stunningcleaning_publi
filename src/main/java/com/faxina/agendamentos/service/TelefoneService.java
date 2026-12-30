package com.faxina.agendamentos.service;

import com.faxina.agendamentos.exception.BusinessException;
import org.springframework.stereotype.Component;

/** Phones are stored as the 10 significant digits of a US number and formatted for display. */
@Component
public class TelefoneService {

    public String normalizarObrigatorio(String telefone) {
        String normalizado = normalizar(telefone);
        if (normalizado == null) {
            throw new BusinessException("Phone is required");
        }
        return normalizado;
    }

    public String normalizar(String telefone) {
        if (telefone == null || telefone.isBlank()) {
            return null;
        }
        String digitos = telefone.replaceAll("[^0-9]", "");
        if (digitos.length() == 11 && digitos.startsWith("1")) {
            digitos = digitos.substring(1);
        }
        if (digitos.length() != 10) {
            throw new BusinessException("Phone must be a 10-digit US number, for example (305) 555-0123");
        }
        if (digitos.charAt(0) == '0' || digitos.charAt(0) == '1') {
            throw new BusinessException("US area codes cannot start with 0 or 1");
        }
        return digitos;
    }
}
