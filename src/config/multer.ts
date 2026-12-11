import path from 'path';
import multer from 'multer';
import { Request } from 'express';
import fs from 'fs';
import { AppError } from '../utils/AppError';

const uploadsDir = path.join(process.cwd() , 'uploads');

if(!fs.existsSync(uploadsDir)){
    fs.mkdirSync(uploadsDir, {recursive:true});
};

const storage = multer.diskStorage({
    destination:function(_req:Request, _file:any ,cb:any){
        cb(null , uploadsDir);
    },
    filename: function(_req:Request , file:any , cb:any){
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
        cb(null , uniqueSuffix + path.extname(file.originalname));
    }
});


const fileFilter = (_req:Request , file:any , cb:any)=>{
    const allowedTypes = /jpeg|jpg|png|webp/;
    const isMimeTypesValid = allowedTypes.test(file.mimetype);
    const isExValid = allowedTypes.test(path.extname(file.originalname).toLowerCase())
    if(isMimeTypesValid && isExValid){
        cb(null , true)
    }else{
        cb(new AppError(400, 'File is (jpeg , jpg , png , webp)'))
    }
};

const limits = {
    fileSize: 5 * 1024 * 1024
};

const upload = multer({storage , fileFilter ,limits})

export default upload