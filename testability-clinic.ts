/**
 * InvoiceSender
 *
 * Represents a tiny invoicing notifier for a small online shop.
 * Given a list of purchased items (name, price, quantity), it calculates a
 * grand total, packages a customer-friendly invoice email (subject + body),
 * and dispatches it to a designated set of recipients through the
 * organization’s mail gateway.
 *
 * It supports USD/EUR presentation for international customers, includes a unique subject for traceability, and
 * maintains a lightweight audit trail of sent invoices.
 * A small demo entry point triggers a sample send so stakeholders can preview the message.
 */

import axios from "axios";
import fs from "fs";
import path from "path";
import moment from "moment";
import { randomUUID } from "crypto";

type LineItem = { name: string; price: number; quantity: number };

const cache: Record<string, any> = {};
let subscribers: string[] = [];
let lastEmailSubject = "";

const sender = new (class InvoiceSender {
  private http = axios;
  private currency: "USD" | "EUR" = "USD";

  constructor() {
    const file = path.join(__dirname, "subscribers.txt");
    try {
      subscribers = fs.existsSync(file)
        ? fs.readFileSync(file, "utf8").split("\n").filter(Boolean)
        : ["fallback@example.com"];
    } catch {
      subscribers = ["fallback@example.com"];
    }

    if (Math.random() > 0.5) this.currency = "EUR";

    const url =
      process.env.EXCHANGE_API ||
      "https://api.exchangerate.host/latest?base=USD&symbols=EUR";
    this.http
      .get(url)
      .then((r) => (cache.eurRate = r.data.rates?.EUR ?? 0.9))
      .catch(() => (cache.eurRate = 0.9));

    setTimeout(() => console.log("[init] ready to send invoices"), 100);
  }

  send(items: LineItem[]): void {
    const totalUSD = items.reduce((sum, i) => sum + i.price * i.quantity, 0);
    const rate = cache.eurRate ?? 0.9;
    const total = this.currency === "EUR" ? totalUSD * rate : totalUSD;

    const stamp = moment().format("YYYY-MM-DD HH:mm:ss");
    lastEmailSubject = `Invoice ${randomUUID()} (${stamp})`;

    const body =
      `Hello,\n\nHere is your invoice in ${this.currency}.\n` +
      `Total: ${total.toFixed(2)}\n\nThanks!`;

    const webhook = process.env.MAIL_WEBHOOK || "https://example.com/send";
    this.http
      .post(webhook, { to: subscribers, subject: lastEmailSubject, body })
      .then((res) => {
        console.log("[send] status:", res.status);
        fs.appendFileSync("audit.log", `[${stamp}] ${lastEmailSubject}\n`);
      })
      .catch((err) => {
        console.error("[send] failed:", err?.message || err);
      });
  }
})();

export function runDemo(): void {
  const items: LineItem[] = [
    { name: "Widget", price: 10, quantity: Math.ceil(Math.random() * 3) },
    { name: "Gadget", price: 5, quantity: 2 },
  ];
  sender.send(items);
}

export function getLastSubject(): string {
  return lastEmailSubject;
}
