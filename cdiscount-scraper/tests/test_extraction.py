"""Tests for HTML extraction, pagination, and URL normalization."""

from __future__ import annotations

from src.discovery.pagination import extract_next_page_url
from src.discovery.product_discovery import extract_product_links_from_html
from src.extraction.product_extractor import extract_product_from_html
from src.utils.urls import build_category_page_url, extract_source_id_from_url, normalize_url

SAMPLE_PRODUCT_HTML = """
<!doctype html>
<html lang="fr">
<head>
  <link rel="canonical" href="https://www.cdiscount.com/informatique/f-10709-test123.html" />
  <script type="application/ld+json">
  {
    "@type": "product",
    "name": "PC Portable Test 15",
    "sku": "TEST123",
    "gtin": "1234567890123",
    "description": "Description courte test",
    "brand": {"@type": "Brand", "name": "TestBrand"},
    "offers": {
      "price": "499.99",
      "priceCurrency": "EUR",
      "availability": "https://schema.org/InStock"
    }
  }
  </script>
</head>
<body>
  <div data-e2e="breadcrumb">
    <ol>
      <li><a href="/">Accueil</a></li>
      <li><a href="/informatique/v-107-0.html">Informatique</a></li>
      <li><a href="/informatique/ordinateurs-pc-portables/l-10709.html">Ordinateur Portable</a></li>
      <li><span aria-current="page">PC Portable Test 15</span></li>
    </ol>
  </div>
  <h1 data-e2e="title">PC Portable Test 15</h1>
  <div data-e2e="product-strengths">
    <ul>
      <li>Ecran 15 pouces</li>
      <li>SSD 512 Go</li>
    </ul>
  </div>
  <div data-e2e="product-strengths">
    <ul>
      <li>Ecran 15 pouces</li>
      <li>SSD 512 Go</li>
    </ul>
  </div>
  <details data-e2e="product-descriptive-marketing" open>
    <div class="PanelContent"><p>Description longue détaillée.</p></div>
  </details>
  <details data-e2e="product-description-block" open>
    <div class="PanelContent">
      <div class="section-title">Informations générales</div>
      <table>
        <tbody>
          <tr><th scope="row">Marque</th><td>TestBrand</td></tr>
          <tr><th scope="row">M-PID</th><td>REF-999</td></tr>
        </tbody>
      </table>
    </div>
  </details>
  <div aria-label="Carrousel d'images">
    <img src="https://www.cdiscount.com/pdt2/1/2/3/1/700x700/test123/rw/img1.jpg" />
    <img src="https://www.cdiscount.com/pdt2/1/2/3/2/700x700/test123/rw/img2.jpg" />
    <img src="https://www.cdiscount.com/pdt2/1/2/3/1/115x115/test123/rw/thumb.jpg" />
  </div>
</body>
</html>
"""


def test_extract_product_from_html_complete() -> None:
    product = extract_product_from_html(
        SAMPLE_PRODUCT_HTML,
        "https://www.cdiscount.com/informatique/f-10709-test123.html#mpos=1|cd",
    )
    assert product.source_id == "test123"
    assert product.manufacturer_reference == "REF-999"
    assert product.gtin == "1234567890123"
    assert product.name == "PC Portable Test 15"
    assert product.brand == "TestBrand"
    assert product.category == "Informatique"
    assert product.subcategory == "Ordinateur Portable"
    assert product.highlights == ["Ecran 15 pouces", "SSD 512 Go"]
    assert product.long_description == "Description longue détaillée."
    assert len(product.specifications) == 2
    assert len(product.images) == 2
    assert product.images[0].is_primary is True
    assert product.validation_status == "valid"


def test_extract_product_incomplete_page() -> None:
    minimal_html = "<html><body><h1 data-e2e='title'>Produit Incomplet</h1></body></html>"
    product = extract_product_from_html(
        minimal_html,
        "https://www.cdiscount.com/informatique/f-10709-incomplet.html",
    )
    assert product.source_id == "incomplet"
    assert product.name == "Produit Incomplet"
    assert product.specifications == []
    assert product.images == []
    assert product.validation_status == "partial"


def test_category_links_and_pagination_loop_prevention() -> None:
    category_html = """
    <div data-e2e="search-result-block">
      <a href="//www.cdiscount.com/informatique/p1/f-10709-abc1.html#mpos=1|cd">
        <article data-e2e="offer-item"><h3 data-e2e="lplr-title">Produit 1</h3></article>
      </a>
      <a href="//www.cdiscount.com/informatique/p2/f-10709-abc2.html#mpos=2|cd">
        <article data-e2e="offer-item"><h3 data-e2e="lplr-title">Produit 2</h3></article>
      </a>
    </div>
    <nav class="pagination-wrapper">
      <div class="pagination-controls-next">
        <a class="button-controls" aria-label="Suivant" href="/informatique/l-10709-2.html">Suivant</a>
      </div>
    </nav>
    """
    links = extract_product_links_from_html(category_html, "https://www.cdiscount.com/informatique/l-10709.html", 1)
    assert [l.source_id for l in links] == ["abc1", "abc2"]

    next_url = extract_next_page_url(
        category_html,
        "https://www.cdiscount.com/informatique/l-10709.html",
        visited_pages={"https://www.cdiscount.com/informatique/l-10709.html"},
    )
    assert next_url == "https://www.cdiscount.com/informatique/l-10709-2.html"

    # Loop prevention if page 2 was already visited
    loop_url = extract_next_page_url(
        category_html,
        "https://www.cdiscount.com/informatique/l-10709.html",
        visited_pages={"https://www.cdiscount.com/informatique/l-10709-2.html"},
    )
    assert loop_url is None


def test_url_helpers() -> None:
    assert normalize_url("//www.cdiscount.com/test/f-10709-sku1.html#mpos=1") == (
        "https://www.cdiscount.com/test/f-10709-sku1.html"
    )
    assert extract_source_id_from_url("https://www.cdiscount.com/x/f-10709-SKU99.html") == "sku99"
    assert build_category_page_url("https://www.cdiscount.com/cat/l-1070904.html", 3) == (
        "https://www.cdiscount.com/cat/l-1070904-3.html"
    )
