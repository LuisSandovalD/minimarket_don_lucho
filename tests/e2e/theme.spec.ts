import { expect, test } from "@playwright/test";

test("el tema Sistema sigue al dispositivo y los temas manuales persisten", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/login");
  const root = page.locator("html");
  const selector = page.getByRole("button", { name: /Cambiar tema/ });
  await expect(root).toHaveClass(/\bdark\b/);
  await expect(selector).toHaveAttribute("title", "Tema: Sistema");

  await selector.click();
  await page.getByRole("menuitemradio", { name: "Claro" }).click();
  await expect(root).toHaveClass(/\blight\b/);
  await page.reload();
  await expect(root).toHaveClass(/\blight\b/);
  await expect(selector).toHaveAttribute("title", "Tema: Claro");

  await selector.click();
  await page.getByRole("menuitemradio", { name: "Oscuro" }).click();
  await expect(root).toHaveClass(/\bdark\b/);
  await page.emulateMedia({ colorScheme: "light" });
  await expect(root).toHaveClass(/\bdark\b/);

  await selector.click();
  await page.getByRole("menuitemradio", { name: "Sistema" }).click();
  await expect(root).toHaveClass(/\blight\b/);
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(root).toHaveClass(/\bdark\b/);
  await page.reload();
  await expect(root).toHaveClass(/\bdark\b/);
  await expect(selector).toHaveAttribute("title", "Tema: Sistema");
});
