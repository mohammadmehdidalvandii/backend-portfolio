import fs from 'fs/promises';
import { ExpressHandler } from "../types/express";

const HEADER_BYTES = 12;
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const readFileHeader = async (filePath:string):Promise<Buffer>=>{
    const handle = await fs.open(filePath , 'r');
    try{
        const buffer = Buffer.alloc(HEADER_BYTES);
        const { bytesRead } = await handle.read(buffer , 0 , HEADER_BYTES , 0);
        return buffer.subarray(0 , bytesRead);
    }finally{
        await handle.close();
    }
};

// Checks the leading bytes against the allowed formats: JPEG, PNG, WebP (RIFF....WEBP).
const hasAllowedSignature = (header:Buffer):boolean =>{
    const isJpeg = header.length >= 3 && header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
    const isPng = header.length >= 8 && header.subarray(0 , 8).equals(PNG_SIGNATURE);
    const isWebp = header.length >= 12
        && header.subarray(0 , 4).toString('ascii') === 'RIFF'
        && header.subarray(8 , 12).toString('ascii') === 'WEBP';
    return isJpeg || isPng || isWebp;
};

// Runs after multer. Rejects files whose content is not a real image, even if the
// client-supplied MIME type and extension claim otherwise. The rejected file is removed.
export const verifyUploadSignature:ExpressHandler = (req , res , next)=>{
    const file = req.file;
    if(!file) return next();

    readFileHeader(file.path)
        .then(async (header)=>{
            if(hasAllowedSignature(header)) return next();

            await fs.unlink(file.path).catch(()=> undefined);
            return res.status(400).json({
                status:'Unsuccessful',
                message:'File is (jpeg , jpg , png , webp)'
            });
        })
        .catch(next);
};
