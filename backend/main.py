from datetime import datetime, timezone
import os
import requests
from dotenv import load_dotenv

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from sqlmodel import SQLModel, Field, Session, create_engine, select

from pydantic import BaseModel

from sqlalchemy import text

load_dotenv()

FINNHUB_API_KEY = os.getenv("FINNHUB_API_KEY")
if not FINNHUB_API_KEY:
    raise RuntimeError("FINNHUB_API_KEY nu este găsit în .env")

FINNHUB_BASE = "https://finnhub.io/api/v1"

engine = create_engine("sqlite:///./app.db", echo=False)

class Company(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    symbol: str = Field(index=True, unique=True)
    name: str | None = None
    pe: float | None = None
    pb: float | None = None
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class SymbolsRequest(BaseModel):
    symbols: list[str]

def create_db():
    SQLModel.metadata.create_all(engine)

def finnhub_financials(symbol: str):
    url = f"{FINNHUB_BASE}/stock/metric"
    r = requests.get(url, params={
        "symbol": symbol,
        "metric": "all",
        "token": FINNHUB_API_KEY
    })
    if r.status_code != 200:
        raise HTTPException(status_code=502,
			    detail=f"Finnhub error {r.status_code}: {r.text}")
    return r.json()

def finnhub_profile(symbol: str):
    url = f"{FINNHUB_BASE}/stock/profile2"
    r = requests.get(url, params={"symbol": symbol, "token": FINNHUB_API_KEY})
    return r.json() if r.status_code == 200 else {}

def extract_pe_pb(data):
    metric = data.get("metric", {})
    series = data.get("series", {}).get("annual", {})

    pe = metric.get("peTTM")
    pb = metric.get("pb")

    if pe is None and "pe" in series and series["pe"]:
        pe = series["pe"][-1]["v"]

    if pb is None and "pb" in series and series["pb"]:
        pb = series["pb"][-1]["v"]

    return (
        float(pe) if pe else None,
        float(pb) if pb else None
    )

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("startup")
def startup():
    create_db()


@app.post("/companies/seed")
def seed():
    symbols = ["AAPL","NVDA","MSFT","META","TSLA",]
    results = []

    for s in symbols:
        try:
            company = add_company(s)
            results.append({"symbol": s, "ok": True, "data": company})
        except HTTPException as e:
            results.append({"symbol": s, "ok": False, "error": e.detail})
        except Exception as e:
            results.append({"symbol": s, "ok": False, "error": str(e)})

    return results

@app.post("/companies/seed20")
def seed20():
    symbols = [
        "AAPL","NVDA","MSFT","META","TSLA",
        "AMZN","GOOGL","NFLX","AMD","INTC",
        "ORCL","IBM","QCOM","AVGO","ADBE",
        "JPM","V","MA","KO","PEP"
    ]
    results = []
    for s in symbols:
        results.append(add_company(s))
    return results



@app.post("/companies/seed_many")
def seed_many(body: SymbolsRequest):
    results = []
    for s in body.symbols:
        try:
            company = add_company(s)
            results.append({"symbol": s.upper(), "ok": True, "data": company})
        except HTTPException as e:
            results.append({"symbol": s.upper(), "ok": False, "error": e.detail})
        except Exception as e:
            results.append({"symbol": s.upper(), "ok": False, "error": str(e)})
    return results

@app.post("/companies/{symbol}")
def add_company(symbol: str):
    symbol = symbol.upper()

    fin = finnhub_financials(symbol)
    pe, pb = extract_pe_pb(fin)

    profile = finnhub_profile(symbol)
    name = profile.get("name") or symbol

    with Session(engine) as session:
        existing = session.exec(select(Company).where(Company.symbol == symbol)).first()

        if existing:
            existing.pe = pe
            existing.pb = pb
            existing.name = name
            existing.updated_at = datetime.now(timezone.utc)
            session.add(existing)
            session.commit()
            session.refresh(existing)
            return existing

        c = Company(symbol=symbol, name=name, pe=pe, pb=pb)
        session.add(c)
        session.commit()
        session.refresh(c)
        return c



@app.get("/companies")
def list_companies(
    pe_min: float | None = Query(default=None),
    pe_max: float | None = Query(default=None),
    pb_min: float | None = Query(default=None),
    pb_max: float | None = Query(default=None),
):
    with Session(engine) as session:
        q = select(Company)

        if pe_min is not None:
            q = q.where(Company.pe >= pe_min)
        if pe_max is not None:
            q = q.where(Company.pe <= pe_max)
        if pb_min is not None:
            q = q.where(Company.pb >= pb_min)
        if pb_max is not None:
            q = q.where(Company.pb <= pb_max)

        return session.exec(q).all()
    


@app.delete("/companies")
def delete_all_companies():
    with Session(engine) as session:
        session.exec(text("DELETE FROM company"))
        session.commit()
    return {"ok": True, "message": "Toate companiile au fost șterse."}


@app.delete("/companies/{company_id}")
def delete_company(company_id: int):
    with Session(engine) as session:
        company = session.get(Company, company_id)
        if not company:
            raise HTTPException(status_code=404, detail="Company not found")

        session.delete(company)
        session.commit()

    return {"ok": True, "message": "Company deleted"}


