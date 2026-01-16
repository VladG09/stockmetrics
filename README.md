### Backend
- FastAPI
- SQLModel
- SQLite
- Requests
- python-dotenv

### Frontend
- React (Vite)
- Axios
- Recharts
- XLSX

---

## Setup

### Backend

```bash
cd backend
python -m venv .venv
.\.venv\Scripts\activate
pip install -r requirements.txt

```

Create a `.env` file in `backend/`:

FINNHUB_API_KEY=YOUR_API_KEY_HERE

### Run backend:
```bash
uvicorn main:app --reload --port 8000
```
### Frontend:

```bash
cd frontend
npm install
npm run dev
```

### Open in browser:


http://localhost:5173

### Notes

The env file is not included in the repository
