import { getPublicApiUrl } from "../config/env";
import { projectServices } from "../services/Project.services";
import { AppError } from "../utils/AppError";
import {Request , Response} from 'express'

export const projectController = {
    async create(req:Request , res:Response){
        const data = req.body;
        const img = req.file?.filename;
        if(!img){
            throw new AppError(400, 'Image is required');
        }
        const project = await projectServices.createProject({
            ...data,
            image:`${getPublicApiUrl()}/uploads/${img}`
        });

        res.status(201).json({
            status:'Successful',
            message:'Project created Successfully ✅',
            data:project
        })
    },
    async update(req:Request , res:Response){
        const id = String(req.params.id)
        const updateData ={
            ...req.body,
            ...(req?.file &&
                {image:`${getPublicApiUrl()}/uploads/${req.file?.filename}`}
            )
        }
        const project = await projectServices.updateProjectById(id, updateData)
        res.status(200).json({
            status:'Successful',
            message:'Project updated successfully ✅',
            data:project
        })
    },
    async delete(req:Request , res:Response){
        const id = String(req.params.id)
        await projectServices.deleteProjectById(id);
        res.status(200).json({
            status:'Successful',
            message:'Delete project successfully ✅'
        })
    },
    async getById(req:Request , res:Response){
        const id = String(req.params.id)
        const project = await projectServices.getProjectById(id);
        res.status(200).json({
            status:'Successful',
            message:'Get project by ID successfully ✅',
            data:project
        })
    },
    async getAllProjects(_req:Request , res:Response){
        const projects = await projectServices.getAllProject();
        res.status(200).json({
            status:'Successful',
            message:"Get all projects successfully ✅",
            data:projects
        })
    }
}
