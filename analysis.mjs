import { label, number } from './csv.mjs';

export function analyze(input) {
    const rows = input.map((row, i) => {
        const pixels = number(row, 'pixeles_parcela', i, { integer: true, min: 1 });
        const valid = number(row, 'pixeles_validos', i, { integer: true, max: pixels });
        const clouds = number(row, 'pixeles_nube', i, { integer: true, max: valid });
        return [label(row, 'parcela', i), label(row, 'escena', i), label(row, 'fecha', i), label(row, 'sensor', i),
            valid / pixels * 100, valid ? clouds / valid * 100 : 'Sin observaciones',
            (valid - clouds) / pixels * 100, label(row, 'fuente', i)];
    });
    return {
        columns: ['Parcela', 'Escena', 'Fecha', 'Sensor', 'Cobertura válida (%)', 'Nubosidad en cobertura válida (%)',
            'Parcela con observación despejada (%)', 'Fuente'],
        rows, summary: rows.length + ' cruces parcela–escena',
    };
}
