// Eixo vertical na tela: Z (padrão) ou Y, como em alguns programas de mecânica. A cena é sempre desenhada com a altura no eixo 2;
// com Y na vertical, mudam os nomes, os sinais e a ordem dos valores mostrados: X = eixo 0, Y = altura, Z = -eixo 1
export const VERT = { y: false };
export const letra = i => (VERT.y ? 'XZY' : 'XYZ')[i], sinal = i => (VERT.y && i === 1 ? -1 : 1), ordem = () => (VERT.y ? [0, 2, 1] : [0, 1, 2]), corDe = i => (VERT.y ? [0, 2, 1] : [0, 1, 2])[i];
export const mostrado = p => ordem().map(i => p[i] * sinal(i) || 0), interno = q => { const p = [0, 0, 0]; ordem().forEach((i, j) => { p[i] = q[j] * sinal(i) || 0; }); return p; };
