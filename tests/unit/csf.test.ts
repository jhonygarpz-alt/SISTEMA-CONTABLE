import { describe, expect, it } from "vitest";
import { parseCsfText, razonSocialCompleta } from "../../src/lib/csf";

// Texto sintético con la misma estructura que la constancia del SAT (datos ficticios)
const TEXT = `Página [1] de [3] CÉDULA DE IDENTIFICACIÓN FISCAL XAX010101AB1 Registro Federal de Contribuyentes EMPRESA EJEMPLO idCIF: 12345678901 VALIDA TU INFORMACIÓN FISCAL CONSTANCIA DE SITUACIÓN FISCAL Lugar y Fecha de Emisión GUADALAJARA , JALISCO A 3 DE MARZO DE 2026 XAX010101AB1 Datos de Identificación del Contribuyente: RFC: XAX010101AB1 Denominación/Razón Social: EMPRESA EJEMPLO Régimen Capital: SOCIEDAD ANONIMA DE CAPITAL VARIABLE Nombre Comercial: EJEMPLO Fecha inicio de operaciones: 01 DE ENERO DE 2020 Estatus en el padrón: ACTIVO Fecha de último cambio de estado: 01 DE ENERO DE 2020 Datos del domicilio registrado Código Postal:44100 Tipo de Vialidad: AVENIDA Nombre de Vialidad: JUAREZ Número Exterior: 100 Número Interior: Nombre de la Colonia: CENTRO Nombre de la Localidad: GUADALAJARA Nombre del Municipio o Demarcación Territorial: GUADALAJARA Nombre de la Entidad Federativa: JALISCO Entre Calle: UNO Y Calle: DOS Actividades Económicas: Página [2] de [3] Orden Actividad Económica Porcentaje Fecha Inicio Fecha Fin 1 Comercio al por mayor 100 01/01/2020 Regímenes: Régimen Fecha Inicio Fecha Fin Régimen General de Ley Personas Morales 01/01/2020 Obligaciones: Descripción de la Obligación Descripción Vencimiento Fecha Inicio Fecha Fin Pago definitivo mensual de IVA. A más tardar el día 17 del mes inmediato posterior al periodo que corresponda. 01/01/2020 Declaración anual de ISR del ejercicio Personas morales. Dentro de los tres meses siguientes al cierre del ejercicio. 01/01/2020 Sus datos personales son incorporados`;

describe("Lectura de constancia de situación fiscal", () => {
  const c = parseCsfText(TEXT)!;
  it("extrae identificación y fecha de emisión", () => {
    expect(c.rfc).toBe("XAX010101AB1");
    expect(c.razonSocial).toBe("EMPRESA EJEMPLO");
    expect(razonSocialCompleta(c)).toBe("EMPRESA EJEMPLO SA DE CV");
    expect(c.fechaEmision).toBe("2026-03-03");
    expect(c.lugarEmision).toBe("GUADALAJARA, JALISCO");
    expect(c.estatusPadron).toBe("ACTIVO");
  });
  it("extrae domicilio (con número interior vacío)", () => {
    expect(c.domicilio.codigoPostal).toBe("44100");
    expect(c.domicilio.numeroInterior).toBeNull();
    expect(c.domicilioTexto).toBe("AVENIDA JUAREZ 100, COL. CENTRO, GUADALAJARA, JALISCO, C.P. 44100");
  });
  it("extrae actividades, regímenes y obligaciones", () => {
    expect(c.actividades).toEqual([{ orden: 1, actividad: "Comercio al por mayor", porcentaje: 100, inicio: "01/01/2020" }]);
    expect(c.regimenes[0].regimen).toBe("Régimen General de Ley Personas Morales");
    expect(c.obligaciones).toHaveLength(2);
    expect(c.obligaciones[1].vencimiento).toContain("tres meses");
  });
  it("rechaza documentos que no son constancias", () => {
    expect(parseCsfText("Factura electrónica RFC: XAX010101AB1")).toBeNull();
  });
});

describe("Variantes de formato de constancias", () => {
  it("abrevia regímenes compuestos (SAPI, SOFOM, ENR)", () => {
    expect(razonSocialCompleta({ razonSocial: "FINANCIERA X", regimenCapital: "SOCIEDAD ANONIMA PROMOTORA DE INVERSION DE CAPITAL VARIABLE, SOCIEDAD FINANCIERA DE OBJETO MULTIPLE, ENTIDAD NO REGULADA" })).toBe("FINANCIERA X SAPI DE CV, SOFOM, ENR");
    expect(razonSocialCompleta({ razonSocial: "EMPRESA Y", regimenCapital: "SOCIEDAD DE RESPONSABILIDAD LIMITADA DE CAPITAL VARIABLE" })).toBe("EMPRESA Y S DE RL DE CV");
  });
  it("ignora marcas de página sin corchetes dentro de las actividades", () => {
    const c = parseCsfText(TEXT.replace("Página [2] de [3]", "Página 2 de 2"))!;
    expect(c.actividades[0].actividad).toBe("Comercio al por mayor");
  });
});

it("omite el número interior 'SIN NUMERO'", () => {
  const c = parseCsfText(TEXT.replace("Número Interior: Nombre de la Colonia:", "Número Interior: SIN NUMERO Nombre de la Colonia:"))!;
  expect(c.domicilioTexto).toBe("AVENIDA JUAREZ 100, COL. CENTRO, GUADALAJARA, JALISCO, C.P. 44100");
});

it("no repite 'INT' cuando el número interior ya lo incluye", () => {
  const c = parseCsfText(TEXT.replace("Número Interior: Nombre de la Colonia:", "Número Interior: INT A PISO 17 Nombre de la Colonia:"))!;
  expect(c.domicilioTexto).toBe("AVENIDA JUAREZ 100, INT. A PISO 17, COL. CENTRO, GUADALAJARA, JALISCO, C.P. 44100");
});
