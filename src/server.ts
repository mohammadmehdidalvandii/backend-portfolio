import 'dotenv/config';
import mongoose from 'mongoose';
import express from 'express';
import cookieParser from 'cookie-parser'
import morgan from 'morgan';
import helmet from 'helmet';
import cors from 'cors'
import { connectToDB } from './config/db';
import notFoundMiddleware from './middleware/notFound.middleware';
import UserRouter from './routes/User.router';
import ProjectRouter from './routes/Project.router';
import CertificateRouter from './routes/Certificate.router';
import TimelineRouter from './routes/TimeLine.router';
import MessageRouter from './routes/Message.router';
import path from 'path';

const app = express();

const uploadsDir  = path.join(process.cwd(), 'uploads')

app.use('/uploads' , express.static(uploadsDir))

// Middleware
app.use(cookieParser());
app.use(express.json());
app.use(express.urlencoded({extended:true}))

app.use(morgan('dev'));
app.use(helmet());
const allowedOrigins = (process.env.CORS_ORIGINS || "")
    .split(",")
    .map(origin => origin.trim())
    .filter(Boolean);

app.use(cors({
    credentials: true,
    origin: allowedOrigins
}));

// Database connection will be established before starting the server.

app.get('/health', (_req, res) => {
    const dbConnected = mongoose.connection.readyState === 1;

    return res.status(dbConnected ? 200 : 503).json({
        status: dbConnected ? 'ok' : 'unhealthy',
        database: dbConnected ? 'connected' : 'disconnected'
    });
});

// Routes
app.use('/api/user' , UserRouter);
app.use('/api/projects', ProjectRouter);
app.use('/api/certificate', CertificateRouter);
app.use('/api/timeline' , TimelineRouter);
app.use('/api/message' , MessageRouter);

// Not found route
app.use(notFoundMiddleware)
const PORT = process.env.PORT || 3000;
const startServer = async () => {
    try {
        await connectToDB();

        app.listen(PORT, () => {
            console.log(`Server Running On ${PORT}`);
        });
    } catch (error) {
        console.error("Failed to start server:", error);
        process.exit(1);
    }
};

void startServer();