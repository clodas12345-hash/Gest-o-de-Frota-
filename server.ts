import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: "25mb" }));

  // API route for AI OCR (Pix Receipt & Odometer reading)
  app.post("/api/ocr-image", async (req, res) => {
    try {
      const { imageBase64, mode } = req.body;
      if (!process.env.GEMINI_API_KEY) {
        return res.status(500).json({ error: "GEMINI_API_KEY is missing." });
      }
      if (!imageBase64) {
        return res.status(400).json({ error: "Imagem não fornecida." });
      }

      const ai = new GoogleGenAI({
        apiKey: process.env.GEMINI_API_KEY,
        httpOptions: {
          headers: {
            "User-Agent": "aistudio-build",
          },
        },
      });

      const match = String(imageBase64).match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
      const mimeType = match ? match[1] : "image/jpeg";
      const base64Data = match ? match[2] : String(imageBase64);

      const promptText =
        mode === "odometer"
          ? `Analyze this vehicle dashboard/odometer photo and extract the total odometer mileage (KM) and fuel level (0 to 8 eighths, where 8 is full tank and 1 is reserve). Return ONLY raw JSON: { "km": number | null, "fuelEighths": number | null, "notes": string }`
          : `Analyze this payment receipt (Comprovante Pix / transferência) and extract the payment amount (in BRL number, e.g. 650.00), the payment date (in YYYY-MM-DD format), and payer/sender name if visible. Return ONLY raw JSON: { "amount": number | null, "date": string | null, "payerName": string | null, "summary": string }`;

      const response = await ai.models.generateContent({
        model: "gemini-3.8-flash",
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: base64Data,
              },
            },
            { text: promptText },
          ],
        },
        config: {
          temperature: 0.1,
          responseMimeType: "application/json",
        },
      });

      let responseText = response.text || "{}";
      responseText = responseText.replace(/```json/g, "").replace(/```/g, "").trim();
      const extracted = JSON.parse(responseText);

      res.json({ success: true, data: extracted });
    } catch (error: any) {
      console.error("AI OCR Error:", error);
      res.status(500).json({ error: error.message || "Falha ao ler imagem com IA" });
    }
  });

  // API route for AI form filling
  app.post("/api/fill-form", async (req, res) => {
    try {
      const { prompt, formType } = req.body;
      
      if (!process.env.GEMINI_API_KEY) {
        return res.status(500).json({ error: "GEMINI_API_KEY is missing." });
      }

      const ai = new GoogleGenAI({
        apiKey: process.env.GEMINI_API_KEY,
        httpOptions: {
          headers: {
            "User-Agent": "aistudio-build",
          },
        },
      });

      let schemaText = "";
      if (formType === "auto") {
        schemaText = `Determine the type of record the user wants to add, and extract the details. If the user mentions a car name, brand, model, or short identifier like 'GKD', 'Onix', 'Cronos', etc., or says 'cadastrar', 'novo carro', classify as type "vehicle" with brand or model set to that name. 
        JSON format: {
          "type": "vehicle" | "fuel" | "maintenance" | "trip" | "expense" | "unknown",
          "data": { 
            // If vehicle: { brand?, model?, plate?, color?, rentalCompany?, startDate?, endDate?, initialKm?, contractNumber?, valorRecebido?, valorSemanal?, financiamento?, seguro?, ipva?, manutencaoPreventiva?, currentKm?, preventiveMaintNextKm?, fuelLevel?, driver?, driverPhone?, caucaoValor?, caucaoData?, caucaoObservacoes?, nextVistoriaDate? }
            // If fuel: { fuelDate?, fuelKm?, fuelLiters?, fuelPricePerLiter?, fuelTotalCost?, fuelType?, fuelStation? }
            // If maintenance: { maintDate?, maintType?, maintDescription?, maintCost?, maintShop?, maintNextKm? }
            // If trip: { tripDate?, tripDriver?, tripStartKm?, tripEndKm?, tripPurpose? }
            // If expense: { expDate?, expCategory?, expDescription?, expCost? }
          }
        }`;
      } else if (formType === "vehicle") {
        schemaText = `Extract vehicle details. JSON format: { brand?: string, model?: string, plate?: string, color?: string, rentalCompany?: string, startDate?: string (YYYY-MM-DD), endDate?: string (YYYY-MM-DD), initialKm?: number, contractNumber?: string, valorRecebido?: number, valorSemanal?: number, financiamento?: number, seguro?: number, ipva?: number, manutencaoPreventiva?: number, currentKm?: number, preventiveMaintNextKm?: number, fuelLevel?: number, driver?: string, driverPhone?: string, caucaoValor?: number, caucaoData?: string (YYYY-MM-DD), caucaoObservacoes?: string, nextVistoriaDate?: string (YYYY-MM-DD) }`;
      } else if (formType === "fuel") {
        schemaText = `Extract fuel log details. JSON format: { fuelDate?: string (YYYY-MM-DD), fuelKm?: number, fuelLiters?: number, fuelPricePerLiter?: number, fuelTotalCost?: number, fuelType?: "Gasolina" | "Etanol" | "Diesel" | "Flex", fuelStation?: string }`;
      } else if (formType === "maintenance") {
        schemaText = `Extract maintenance log details. JSON format: { maintDate?: string (YYYY-MM-DD), maintType?: "Revisão" | "Preventiva" | "Corretiva" | "Pneus" | "Outro", maintDescription?: string, maintCost?: number, maintShop?: string, maintNextKm?: number }`;
      } else if (formType === "trip") {
        schemaText = `Extract trip log details. JSON format: { tripDate?: string (YYYY-MM-DD), tripDriver?: string, tripStartKm?: number, tripEndKm?: number, tripPurpose?: string }`;
      } else if (formType === "expense") {
        schemaText = `Extract expense details. JSON format: { expDate?: string (YYYY-MM-DD), expCategory?: "Lavagem" | "Estacionamento" | "Pedágio" | "Multa" | "Outros", expDescription?: string, expCost?: number }`;
      } else {
        return res.status(400).json({ error: "Invalid formType" });
      }

      const systemPrompt = `You are a helpful data extraction assistant. Your task is to extract information from the user's input and return it in JSON format based on the following schema requirement. Do not wrap the JSON in markdown code blocks. Just return raw JSON.
      
Schema requirement: ${schemaText}`;

      const response = await ai.models.generateContent({
        model: "gemini-3.8-flash",
        contents: prompt,
        config: {
          systemInstruction: systemPrompt,
          temperature: 0.1,
          responseMimeType: "application/json"
        }
      });

      let responseText = response.text || "{}";
      responseText = responseText.replace(/```json/g, "").replace(/```/g, "").trim();
      const extractedData = JSON.parse(responseText);

      res.json({ success: true, data: extractedData });
    } catch (error: any) {
      console.error("AI Fill Error:", error);
      const errMsg = error.message || "";
      if (errMsg.includes("resource_exhausted") || errMsg.includes("quota") || errMsg.includes("429")) {
        return res.status(429).json({ error: "Limite de cota da IA excedido temporariamente. Por favor, preencha os dados manualmente." });
      }
      res.status(500).json({ error: errMsg || "Failed to process AI request" });
    }
  });

  // API route to return verified state IPVA payment options (cash discount & interest-free installments)
  const STATE_IPVA_RULES: Record<string, { aliquotaPercent: number; cashDiscountPercent: number; maxInstallmentsNoInterest: number; cashDeadlineNote: string; installmentNote: string; summary: string; portalUrl: string }> = {
    AC: { aliquotaPercent: 2.0, cashDiscountPercent: 10, maxInstallmentsNoInterest: 5, cashDeadlineNote: "10% em cota única no 1º vencimento.", installmentNote: "Até 5x mensais sem juros.", summary: "SEFAZ-AC (2%) concede 10% à vista ou até 5x sem juros.", portalUrl: "https://sefaz.ac.gov.br/" },
    AL: { aliquotaPercent: 3.0, cashDiscountPercent: 5, maxInstallmentsNoInterest: 6, cashDeadlineNote: "5% em cota única no prazo inicial.", installmentNote: "Até 6x sem juros.", summary: "SEFAZ-AL (3%) oferece 5% à vista ou até 6x sem juros.", portalUrl: "https://www.sefaz.al.gov.br/" },
    AP: { aliquotaPercent: 3.0, cashDiscountPercent: 20, maxInstallmentsNoInterest: 6, cashDeadlineNote: "20% em cota única até a data limite.", installmentNote: "Até 6x mensais sem juros.", summary: "SEFAZ-AP (3%) concede 20% à vista ou até 6x sem juros.", portalUrl: "https://www.sefaz.ap.gov.br/" },
    AM: { aliquotaPercent: 2.0, cashDiscountPercent: 10, maxInstallmentsNoInterest: 3, cashDeadlineNote: "10% em cota única no 1º vencimento.", installmentNote: "Até 3x mensais sem juros.", summary: "SEFAZ-AM (2%) oferece 10% à vista ou até 3x sem juros.", portalUrl: "https://www.sefaz.am.gov.br/" },
    BA: { aliquotaPercent: 2.5, cashDiscountPercent: 15, maxInstallmentsNoInterest: 5, cashDeadlineNote: "15% na cota única antecipada (ou 8% na 1ª cota).", installmentNote: "Até 5x mensais sem juros.", summary: "SEFAZ-BA (2,5%) oferece até 15% à vista ou até 5x sem juros.", portalUrl: "https://www.sefaz.ba.gov.br/" },
    CE: { aliquotaPercent: 3.0, cashDiscountPercent: 5, maxInstallmentsNoInterest: 5, cashDeadlineNote: "5% à vista (até 10% com Sua Nota Tem Valor).", installmentNote: "Até 5x mensais sem juros.", summary: "SEFAZ-CE (3%) concede 5% à vista ou até 5x sem juros.", portalUrl: "https://www.sefaz.ce.gov.br/" },
    DF: { aliquotaPercent: 3.5, cashDiscountPercent: 10, maxInstallmentsNoInterest: 6, cashDeadlineNote: "10% em cota única.", installmentNote: "Até 6x mensais sem juros.", summary: "SEFAZ-DF (3,5%) oferece 10% à vista ou até 6x sem juros.", portalUrl: "https://www.receita.fazenda.df.gov.br/" },
    ES: { aliquotaPercent: 2.0, cashDiscountPercent: 15, maxInstallmentsNoInterest: 6, cashDeadlineNote: "15% em cota única.", installmentNote: "Até 6x mensais sem juros.", summary: "SEFAZ-ES (2%) concede 15% à vista ou até 6x sem juros.", portalUrl: "https://sefaz.es.gov.br/" },
    GO: { aliquotaPercent: 3.75, cashDiscountPercent: 8, maxInstallmentsNoInterest: 10, cashDeadlineNote: "8% em cota única.", installmentNote: "Até 10x mensais sem juros.", summary: "Economia-GO (3,75%) concede 8% à vista ou até 10x sem juros.", portalUrl: "https://www.economia.go.gov.br/" },
    MA: { aliquotaPercent: 2.5, cashDiscountPercent: 10, maxInstallmentsNoInterest: 3, cashDeadlineNote: "10% em cota única até fevereiro.", installmentNote: "Até 3x mensais sem juros.", summary: "SEFAZ-MA (2,5%) oferece 10% à vista ou até 3x sem juros.", portalUrl: "https://sistemas1.sefaz.ma.gov.br/" },
    MT: { aliquotaPercent: 3.0, cashDiscountPercent: 5, maxInstallmentsNoInterest: 8, cashDeadlineNote: "Até 5% em cota única antecipada.", installmentNote: "Até 8x mensais sem juros.", summary: "SEFAZ-MT (3%) concede até 5% à vista ou até 8x sem juros.", portalUrl: "https://www5.sefaz.mt.gov.br/" },
    MS: { aliquotaPercent: 3.5, cashDiscountPercent: 15, maxInstallmentsNoInterest: 5, cashDeadlineNote: "15% em cota única em janeiro.", installmentNote: "Até 5x mensais sem juros.", summary: "SEFAZ-MS (3,5%) oferece 15% à vista ou até 5x sem juros.", portalUrl: "https://www.sefaz.ms.gov.br/" },
    MG: { aliquotaPercent: 4.0, cashDiscountPercent: 3, maxInstallmentsNoInterest: 3, cashDeadlineNote: "3% em cota única (+3% Bom Pagador).", installmentNote: "Até 3x mensais sem juros.", summary: "SEF-MG (4%) concede 3% à vista (até 6% c/ Bom Pagador) ou até 3x sem juros.", portalUrl: "https://www.fazenda.mg.gov.br/" },
    PA: { aliquotaPercent: 2.5, cashDiscountPercent: 5, maxInstallmentsNoInterest: 3, cashDeadlineNote: "5% base à vista (até 15% sem multas).", installmentNote: "Até 3x mensais sem juros.", summary: "SEFAZ-PA (2,5%) oferece 5% a 15% à vista ou até 3x sem juros.", portalUrl: "https://www.sefa.pa.gov.br/" },
    PB: { aliquotaPercent: 2.5, cashDiscountPercent: 10, maxInstallmentsNoInterest: 3, cashDeadlineNote: "10% em cota única na 1ª parcela.", installmentNote: "Até 3x mensais sem juros.", summary: "SEFAZ-PB (2,5%) concede 10% à vista ou até 3x sem juros.", portalUrl: "https://www.sefaz.pb.gov.br/" },
    PR: { aliquotaPercent: 1.9, cashDiscountPercent: 6, maxInstallmentsNoInterest: 5, cashDeadlineNote: "6% em cota única em janeiro.", installmentNote: "Até 5x mensais sem juros.", summary: "Receita-PR (1,9%) oferece 6% à vista ou até 5x sem juros.", portalUrl: "https://www.fazenda.pr.gov.br/" },
    PE: { aliquotaPercent: 2.4, cashDiscountPercent: 7, maxInstallmentsNoInterest: 10, cashDeadlineNote: "7% em cota única antecipada.", installmentNote: "Até 10x mensais sem juros.", summary: "SEFAZ-PE (2,4%) oferece 7% à vista ou até 10x sem juros.", portalUrl: "https://www.sefaz.pe.gov.br/" },
    PI: { aliquotaPercent: 2.5, cashDiscountPercent: 15, maxInstallmentsNoInterest: 3, cashDeadlineNote: "15% até janeiro (ou 10% até fevereiro).", installmentNote: "Até 3x mensais sem juros.", summary: "SEFAZ-PI (2,5%) oferece até 15% à vista ou até 3x sem juros.", portalUrl: "https://portal.sefaz.pi.gov.br/" },
    RJ: { aliquotaPercent: 4.0, cashDiscountPercent: 3, maxInstallmentsNoInterest: 3, cashDeadlineNote: "3% em cota única.", installmentNote: "Até 3x mensais sem juros.", summary: "SEFAZ-RJ (4%) oferece 3% à vista ou até 3x sem juros.", portalUrl: "https://www.fazenda.rj.gov.br/" },
    RN: { aliquotaPercent: 3.0, cashDiscountPercent: 5, maxInstallmentsNoInterest: 7, cashDeadlineNote: "5% em cota única na 1ª data.", installmentNote: "Até 7x mensais sem juros.", summary: "SET-RN (3%) concede 5% à vista ou até 7x sem juros.", portalUrl: "https://www.set.rn.gov.br/" },
    RS: { aliquotaPercent: 3.0, cashDiscountPercent: 3, maxInstallmentsNoInterest: 6, cashDeadlineNote: "3% base (+ bônus Bom Motorista/Cidadão).", installmentNote: "Até 6x mensais sem juros.", summary: "SEFAZ-RS (3%) concede 3% base à vista ou até 6x sem juros.", portalUrl: "https://www.sefaz.rs.gov.br/" },
    RO: { aliquotaPercent: 2.0, cashDiscountPercent: 10, maxInstallmentsNoInterest: 1, cashDeadlineNote: "10% à vista (60d antes) ou 5% (30d antes).", installmentNote: "Exercício atual apenas em cota única.", summary: "SEFIN-RO (2%) oferece até 10% à vista antecipada.", portalUrl: "https://www.sefin.ro.gov.br/" },
    RR: { aliquotaPercent: 3.0, cashDiscountPercent: 10, maxInstallmentsNoInterest: 10, cashDeadlineNote: "10% em cota única até fevereiro.", installmentNote: "Até 10x mensais sem juros.", summary: "SEFAZ-RR (3%) oferece 10% à vista ou até 10x sem juros.", portalUrl: "https://www.sefaz.rr.gov.br/" },
    SC: { aliquotaPercent: 2.0, cashDiscountPercent: 0, maxInstallmentsNoInterest: 3, cashDeadlineNote: "Sem desconto padrão na cota única.", installmentNote: "Até 3x mensais sem juros.", summary: "SEF-SC (2%) permite parcelamento em até 3x sem juros.", portalUrl: "https://www.sef.sc.gov.br/" },
    SP: { aliquotaPercent: 4.0, cashDiscountPercent: 3, maxInstallmentsNoInterest: 5, cashDeadlineNote: "3% em cota única em janeiro.", installmentNote: "De 3x a 5x mensais sem juros.", summary: "SEFAZ-SP (4%) oferece 3% à vista ou até 5x sem juros.", portalUrl: "https://portal.fazenda.sp.gov.br/" },
    SE: { aliquotaPercent: 2.5, cashDiscountPercent: 10, maxInstallmentsNoInterest: 1, cashDeadlineNote: "10% em cota única até março.", installmentNote: "Sem parcelamento direto sem juros pela SEFAZ.", summary: "SEFAZ-SE (2,5%) concede 10% à vista.", portalUrl: "https://www.sefaz.se.gov.br/" },
    TO: { aliquotaPercent: 2.0, cashDiscountPercent: 10, maxInstallmentsNoInterest: 10, cashDeadlineNote: "10% em cota única em janeiro.", installmentNote: "Até 10x mensais sem juros.", summary: "SEFAZ-TO (2%) oferece 10% à vista ou até 10x sem juros.", portalUrl: "https://www.sefaz.to.gov.br/" },
  };

  app.post("/api/ipva-payment-options", (req, res) => {
    const rawUf = typeof req.body?.stateUf === "string" ? req.body.stateUf.trim().toUpperCase() : "";
    const parsedYear = Number(req.body?.year);

    const rule = STATE_IPVA_RULES[rawUf];
    if (!rule) {
      return res.status(400).json({ error: "Estado (UF) inválido." });
    }
    if (!Number.isInteger(parsedYear) || parsedYear < 2020 || parsedYear > 2040) {
      return res.status(400).json({ error: "Ano do IPVA inválido." });
    }

    res.json({
      success: true,
      data: {
        stateUf: rawUf,
        year: parsedYear,
        aliquotaPercent: rule.aliquotaPercent,
        cashDiscountPercent: rule.cashDiscountPercent,
        maxInstallmentsNoInterest: rule.maxInstallmentsNoInterest,
        cashDeadlineNote: rule.cashDeadlineNote,
        installmentNote: rule.installmentNote,
        summary: `${rule.summary} Consulte sempre o portal oficial da SEFAZ-${rawUf} para confirmar datas do exercício ${parsedYear}.`,
        sources: [{ title: `Portal Oficial SEFAZ-${rawUf}`, uri: rule.portalUrl }],
        updatedAt: new Date().toISOString(),
      },
    });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
