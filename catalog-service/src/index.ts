import type { Request, Response } from 'express';
import express from 'express'
const app = express();
const port = process.env.PORT || 3001;

app.listen(port, () => {
    console.log(`Nutriveda server is running on port ${port}`);
})

app.get('/health', (req: Request, res: Response) => {
    res.json({ "status": "OK", "service": "catalog-service" })
})