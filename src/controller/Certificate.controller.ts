import { getPublicApiUrl } from "../config/env";
import { certificateServices } from "../services/Certificate.services";
import { AppError } from "../utils/AppError";
import { Request , Response } from "express";

export const certificateController = {
    async create(req:Request , res:Response){
        const data = req.body;
        const img = req.file?.filename;
        if(!img){
            throw new AppError(400, 'Image is required');
        };
        const certificate = await certificateServices.createCertificate({
            ...data,
            image:`${getPublicApiUrl()}/uploads/${img}`
        });

        res.status(201).json({
            status:'Successful',
            message:'Certificate created successfully ✅',
            data:certificate,
        });
    },
    async update(req:Request , res:Response){
        const id = String(req.params.id);
        const updateData = {
            ...req.body,
            ...(req?.file && {image:`${getPublicApiUrl()}/uploads/${req.file?.filename}`})
        }

        const certificate = await certificateServices.updateCertificateById(id , updateData);
        res.status(200).json({
            status:'Successful',
            message:'Certificate updated successfully ✅',
            data:certificate
        })
    },
    async delete(req:Request , res:Response){
        const id = String(req.params.id);
        await certificateServices.deleteCertificateById(id);
        res.status(200).json({
            status:'Successful',
            message:'Delete certificate successfully ✅'
        })
    },
    async getById(req:Request , res:Response){
        const id = String(req.params.id);
        const certificate = await certificateServices.getCertificateById(id);
        res.status(200).json({
            status:'Successful',
            message:'Get certificate by ID successfully ✅',
            data:certificate,
        })
    },
    async getAll(_req:Request , res:Response){
        const certificates = await certificateServices.getAllCertificates();
        res.status(200).json({
            status:'Successful',
            message:'Get all certificates successfully ✅',
            data:certificates
        })
    }
}
