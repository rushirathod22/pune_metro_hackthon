# MetroMind — Adaptive Urban Transit Intelligence

**Think smarter. Travel better.**

MetroMind is a Gemini-powered multimodal urban mobility web application (Hackathon MVP) focused on Pune, India, combining:

1. **Smart Journey Planner** — Multimodal journey recommendations tailored to budget, walking preference, and transfers.
2. **AI Disruption Agent** — Evaluates simulated transit disruptions and generates adaptive alternatives while keeping the original journey visible.
3. **Transit Lens** — Multimodal Gemini Vision interpretation & translation of station signage, route boards, and transit notices.
4. **Crowd Forecast (Simulated MVP)** — Simulated station crowd scores across time slots.
5. **Smart Ride Pooling (Simulated MVP)** — Simulated last-mile commuter matching with estimated shared cost savings.
6. **Accessibility Mode** — Prioritizes low-walking and simpler-transfer options.
7. **Multilingual Travel Companion** — Supports English, Hindi, and Marathi.

## Local Setup

### 1. Environment Variables
Copy `.env.example` to `backend/.env` and set your `GEMINI_API_KEY`:
```bash
cp .env.example backend/.env
```

### 2. Backend (FastAPI)
```bash
cd metromind/backend
python -m venv .venv
# Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

### 3. Frontend (React + Vite + Tailwind CSS)
```bash
cd metromind/frontend
npm install
npm run dev
```

Open `http://localhost:5173`.

## Testing
```bash
cd metromind/backend
pytest -v
```

## Cloud Run Deployment
Build and deploy the single-container service using `metromind/Dockerfile`:
```bash
gcloud run deploy metromind --source ./metromind --allow-unauthenticated --set-env-vars GEMINI_API_KEY=your_key
```
