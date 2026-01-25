# Edge Trading Buddy

Real-time trading dashboard for Gap and Go momentum trading with Level 2 order book visualization, momentum indicators, position sizing, and audio alerts.

## Project Structure

```
edge-trading-buddy/
├── frontend/          # React + Vite + TypeScript frontend
├── backend/           # FastAPI Python backend
└── scripts/           # Build and utility scripts
```

## Prerequisites

- **Node.js** 18+ and npm
- **Python** 3.11+
- **Interactive Brokers TWS** or IB Gateway (for live data)

## Setup Instructions

### Frontend Setup

```bash
cd frontend
npm install
npm run dev
```

The frontend will be available at **http://localhost:5173**

### Backend Setup

```bash
cd backend

# Create virtual environment (recommended)
python -m venv venv

# Activate virtual environment
# Windows:
venv\Scripts\activate
# macOS/Linux:
source venv/bin/activate

# Install dependencies
pip install -r requirements.txt

# Run the development server
uvicorn main:app --reload
```

The backend API will be available at **http://localhost:8000**

## Development Commands

### Frontend

| Command | Description |
|---------|-------------|
| `npm run dev` | Start development server on port 5173 |
| `npm run build` | Build for production |
| `npm run typecheck` | Run TypeScript type checking |
| `npm run lint` | Run ESLint |

### Backend

| Command | Description |
|---------|-------------|
| `uvicorn main:app --reload` | Start development server on port 8000 |
| `python -m py_compile main.py` | Check Python syntax |

## Tech Stack

### Frontend
- React 18
- Vite
- TypeScript
- Tailwind CSS
- Lucide React (icons)

### Backend
- FastAPI
- Uvicorn
- WebSockets
- ib_insync (IBKR API)
- Pandas
- NumPy

## License

Private - All rights reserved
