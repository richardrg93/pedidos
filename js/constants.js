/**
 * Constantes y helpers puros de Arte-Sano — Pedidos y Comandas
 * Se carga antes de /app.js y se incluye en el caché offline de /sw.js.
 */
window.AS_CONST = (() => {
  "use strict";

  const HELADO_SABORES = [
    "Limón",
    "Dulce de leche",
    "Super dulce de leche",
    "Dulce de granizado",
    "Tramontana",
    "Frutos rojos al agua",
    "Crema americana",
    "Menta granizada",
    "Chocolate",
    "Chocolate con almendras",
    "Granizado",
    "Sambayón",
    "Frutilla al agua",
    "Frutilla a la crema",
    "Banana con dulce de leche",
    "Maracuyá",
    "Mascarpone",
  ];

  // Fallback de datos solo si localStorage está vacío y no hay conexión a Supabase
  const ARTESANO_SEED = [
    { nombre: "Pizzas", platos: [
      ["Pizza de muzzarella", 12000], ["Pizza napolitana", 14000], ["Pizza de jamón y morrones", 15500],
      ["Pizza fugazzeta", 14500], ["Pizza cuatro quesos", 17000],
    ]},
    { nombre: "Hamburguesas", platos: [
      ["Hamburguesa clásica", 10500], ["Hamburguesa con cheddar y panceta", 13000],
      ["Hamburguesa doble", 15500], ["Hamburguesa completa", 14000], ["Hamburguesa de lentejas", 11000],
    ]},
    { nombre: "Milanesas XXL", platos: [
      ["Milanesa XXL clásica", 23000], ["Milanesa XXL napolitana", 28000],
      ["Milanesa XXL a caballo", 26000], ["Milanesa XXL con cheddar y panceta", 30000],
    ]},
    { nombre: "Empanadas", platos: [
      ["Empanada de carne", 2200], ["Empanada de carne picante", 2300], ["Empanada de pollo", 2100],
      ["Empanada de jamón y queso", 2000], ["Empanada de humita", 2000], ["Empanada caprese", 2100],
    ]},
    { nombre: "Bebidas", destino: "barra", platos: [
      ["Coca-Cola", 2500], ["Fanta", 2500], ["Sprite", 2500], ["Pomelo", 2500],
    ]},
    { nombre: "Helados", destino: "barra", platos: [
      ["Pote de helado 1/4 KG", 7000], ["Pote de helado 1/2 KG", 13000], ["Pote de helado 1 KG", 21000],
    ]},
  ];

  // Imagen representativa de cada categoría para los filtros con foto (Nuevo pedido y Carta)
  const catTileImgFor = (name) => {
    const n = String(name || "").toLowerCase();
    if (n.includes("pizza")) return "/img/cat-pizzas.webp";
    if (n.includes("milanesa") || n.includes("plato del d")) return "/img/cat-milanesas.webp";
    if (n.includes("hamburg")) return "/img/cat-hamburguesas.webp";
    if (n.includes("papa")) return "/img/cat-papas.jpg";
    if (n.includes("empanada")) return "/img/cat-empanadas.webp";
    if (n.includes("helado") || n.includes("postre")) return "/img/helado-kilo.jpg";
    if (n.includes("infusi")) return "/img/cat-infusiones.jpg";
    if (n.includes("bebida") || n.includes("cerveza") || n.includes("trago") || n.includes("vino") || n.includes("lata")) return "/img/cat-bebidas.jpg";
    return "";
  };

  return { HELADO_SABORES, ARTESANO_SEED, catTileImgFor };
})();
