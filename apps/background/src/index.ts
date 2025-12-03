import express from 'express';
import routes from './routes/user';
import loopRoutes from './routes/loop';
import { initializeAllDataFiles } from './utils/fileManager';

const app = express();
app.use(express.json());

// 데이터 파일 초기화
initializeAllDataFiles();

// 라우터 연결
app.use('/user', routes);
app.use('/loop', loopRoutes);

export default app;